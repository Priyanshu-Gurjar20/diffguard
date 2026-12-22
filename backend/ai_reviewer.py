import os
import time
from google import genai
from dotenv import load_dotenv

load_dotenv()

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

SKIP_KEYWORDS = (
    "image", "tts", "audio", "video", "veo", "imagen",
    "embedding", "robotics", "computer-use", "deep-research", "exp"
)


def _get_candidate_models() -> list[str]:
    models = ["gemini-3.8-flash"]
    try:
        for m in client.models.list():
            name = (m.name or "").replace("models/", "")
            actions = getattr(m, "supported_actions", []) or []
            if (
                "gemini" in name
                and "generateContent" in actions
                and not any(k in name.lower() for k in SKIP_KEYWORDS)
                and name not in models
            ):
                models.append(name)
    except Exception:
        pass
    return models


def review_code_diff(pr_title: str, diff_text: str) -> str:
    if not diff_text.strip():
        return "### DiffGuard AI Review\nNo code changes detected in this Pull Request."

    prompt = f"""
You are DiffGuard, an expert Senior Software Engineer and Security Reviewer.
Review the following GitHub Pull Request diff and provide actionable, concise feedback in clean Markdown.

PR Title: {pr_title}

Format your response strictly with these sections:
### 🛡️ DiffGuard AI Code Review
**Summary:** (1-2 sentences summarizing what this PR changes)

**Potential Bugs & Security Risks:**
- List specific issues with file/line context, or write "None detected."

**Code Quality & Suggestions:**
- List improvements for readability, edge cases, or performance, or write "Looks clean!"

**Verdict:** `APPROVE` or `REQUEST CHANGES`

Git Diff:
---
{diff_text[:15000]}
---
"""

    last_error = None
    for model_name in _get_candidate_models():
        try:
            print(f"Trying Gemini model: {model_name}...")
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
            )
            return response.text or "### DiffGuard AI Review\nUnable to generate review at this moment."
        except Exception as e:
            last_error = e
            print(f"Model {model_name} failed, switching...")
            time.sleep(1)

    raise last_error