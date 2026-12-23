import os
import hmac
import hashlib
from fastapi import FastAPI, Request, HTTPException, BackgroundTasks, Depends
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from ai_reviewer import review_code_diff
from github_service import get_installation_token, get_pr_diff, post_pr_comment, get_repo_installation_id
from database import SessionLocal, PRReview, init_db
from auth import router as auth_router, get_current_user, get_optional_user

load_dotenv()

app = FastAPI(title="DiffGuard AI PR Reviewer")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)

WEBHOOK_SECRET = os.getenv("GITHUB_WEBHOOK_SECRET", "")


@app.on_event("startup")
def on_startup():
    init_db()


def verify_signature(payload_body: bytes, signature_header: str) -> bool:
    if not WEBHOOK_SECRET:
        return True
    if not signature_header or not signature_header.startswith("sha256="):
        return False
    expected = "sha256=" + hmac.new(
        WEBHOOK_SECRET.encode("utf-8"),
        payload_body,
        hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature_header)


def extract_verdict(review_text: str) -> str:
    upper = review_text.upper()
    if "REQUEST CHANGES" in upper:
        return "REQUEST CHANGES"
    if "APPROVE" in upper:
        return "APPROVE"
    return "COMMENTED"


async def process_pr_review(installation_id: int, repo_full_name: str, pr_number: int, pr_title: str, author: str):
    db = SessionLocal()
    try:
        print(f"Starting AI review for {repo_full_name} PR #{pr_number}...")
        token = await get_installation_token(installation_id)
        diff_text = await get_pr_diff(repo_full_name, pr_number, token)
        review_markdown = review_code_diff(pr_title, diff_text)
        await post_pr_comment(repo_full_name, pr_number, review_markdown, token)

        record = PRReview(
            repo_name=repo_full_name,
            pr_number=pr_number,
            pr_title=pr_title,
            author=author,
            verdict=extract_verdict(review_markdown),
            review_markdown=review_markdown,
        )
        db.add(record)
        db.commit()
        print(f"AI Review posted & saved to MySQL for {repo_full_name} PR #{pr_number}!")
    except Exception as e:
        db.rollback()
        print(f"Error reviewing PR #{pr_number}: {e}")
    finally:
        db.close()


@app.get("/")
def health_check():
    return {"status": "DiffGuard is running"}


@app.get("/api/reviews")
def get_reviews(user: dict | None = Depends(get_optional_user)):
    db = SessionLocal()
    try:
        query = db.query(PRReview)
        if user:
            query = query.filter(PRReview.repo_name.ilike(f"{user['login']}/%"))
        reviews = query.order_by(PRReview.created_at.desc()).all()
        return [
            {
                "id": r.id,
                "repo_name": r.repo_name,
                "pr_number": r.pr_number,
                "pr_title": r.pr_title,
                "author": r.author,
                "verdict": r.verdict,
                "review_markdown": r.review_markdown,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in reviews
        ]
    finally:
        db.close()


@app.get("/api/stats")
def get_stats(user: dict | None = Depends(get_optional_user)):
    db = SessionLocal()
    try:
        query = db.query(PRReview)
        if user:
            query = query.filter(PRReview.repo_name.ilike(f"{user['login']}/%"))
        total = query.count()
        approved = query.filter(PRReview.verdict == "APPROVE").count()
        changes_requested = query.filter(PRReview.verdict == "REQUEST CHANGES").count()
        return {
            "total_reviews": total,
            "approved": approved,
            "changes_requested": changes_requested,
        }
    finally:
        db.close()


@app.delete("/api/reviews/{review_id}")
def delete_review(review_id: int, user: dict = Depends(get_current_user)):
    db = SessionLocal()
    try:
        record = db.query(PRReview).filter(PRReview.id == review_id).first()
        if not record:
            raise HTTPException(status_code=404, detail="Review not found")
        if not record.repo_name.lower().startswith(f"{user['login'].lower()}/"):
            raise HTTPException(status_code=403, detail="Not authorized to delete this review")
        db.delete(record)
        db.commit()
        return {"message": f"Review #{review_id} deleted", "id": review_id}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Delete failed: {str(e)}")
    finally:
        db.close()


@app.post("/api/reviews/{review_id}/rereview")
async def rereview_pr(
    review_id: int,
    background_tasks: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = SessionLocal()
    try:
        record = db.query(PRReview).filter(PRReview.id == review_id).first()
        if not record:
            raise HTTPException(status_code=404, detail="Review not found")
        if not record.repo_name.lower().startswith(f"{user['login'].lower()}/"):
            raise HTTPException(status_code=403, detail="Not authorized to re-review this PR")

        installation_id = await get_repo_installation_id(record.repo_name)
        background_tasks.add_task(
            process_pr_review,
            installation_id,
            record.repo_name,
            record.pr_number,
            record.pr_title,
            record.author,
        )
        return {
            "message": f"Re-review queued for {record.repo_name} PR #{record.pr_number}",
            "repo_name": record.repo_name,
            "pr_number": record.pr_number,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Re-review failed: {str(e)}")
    finally:
        db.close()


@app.post("/webhook")
async def github_webhook(request: Request, background_tasks: BackgroundTasks):
    payload_body = await request.body()
    signature = request.headers.get("X-Hub-Signature-256", "")

    if not verify_signature(payload_body, signature):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")

    event = request.headers.get("X-GitHub-Event", "")
    if event != "pull_request":
        return {"message": f"Ignored event: {event}"}

    data = await request.json()
    action = data.get("action")
    if action not in ("opened", "reopened", "synchronize"):
        return {"message": f"Ignored PR action: {action}"}

    installation_id = data["installation"]["id"]
    repo_full_name = data["repository"]["full_name"]
    pr_number = data["pull_request"]["number"]
    pr_title = data["pull_request"]["title"]
    author = data["pull_request"]["user"]["login"]

    background_tasks.add_task(
        process_pr_review,
        installation_id,
        repo_full_name,
        pr_number,
        pr_title,
        author,
    )
    return {"message": "Review queued"}