"""
backend/services/vlm/vlm_service.py
─────────────────────────────────────
Server-side VLM processing service.

Receives frames from Jetson edge clients, runs heavy VLM reasoning,
returns structured anomaly reports back to the caller and optionally
stores them directly via the anomaly pipeline.

Recommended models (swap via VLM_MODEL env var):
  - llava-1.6-mistral-7b  (local, via Ollama)
  - gpt-4o                (OpenAI API)
  - claude-3-5-sonnet     (Anthropic API)
  - gemini-1.5-flash      (Google API)
"""

import os
import base64
import json
import httpx
from typing import Optional

# ── Configuration ──────────────────────────────────────────────────────────────
VLM_MODEL       = os.getenv("VLM_MODEL",    "gpt-4o")          # swap as needed
OPENAI_API_KEY  = os.getenv("OPENAI_API_KEY", "")
ANTHROPIC_KEY   = os.getenv("ANTHROPIC_API_KEY", "")
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")

# System prompt: instructs the VLM to return structured JSON
VLM_SYSTEM_PROMPT = """
You are a safety monitoring AI analysing frames from industrial/security robot cameras.
Your task: examine the image and local detection hints, then return a JSON object ONLY.

Required JSON fields:
{
  "should_alert":   bool,        // true if this warrants a safety alert
  "severity":       "High" | "Medium" | "Low",
  "type":           string,      // e.g. "Fire", "Intrusion", "Equipment Failure"
  "description":    string,      // concise human-readable summary (max 120 chars)
  "confidence":     float,       // 0.0–1.0, your confidence in this assessment
  "reasoning":      string       // brief explanation of your decision
}

Rules:
- Return ONLY valid JSON. No markdown, no preamble.
- Be conservative: if uncertain, prefer lower severity.
- "should_alert" = true only for genuine safety concerns.
- For empty/clear scenes with no anomalies, set should_alert=false, severity="Low".
""".strip()


class VLMService:
    """
    Unified VLM client that supports multiple backends.
    Select backend via VLM_MODEL env var.
    """

    async def analyse(
        self,
        image_b64: str,
        local_detections: list,
        context: dict = None,
    ) -> dict:
        """
        Main entry point.  Returns a structured anomaly dict.
        Falls back to a safe default if VLM call fails.
        """
        user_prompt = self._build_user_prompt(local_detections, context or {})

        try:
            if VLM_MODEL.startswith("gpt"):
                raw = await self._call_openai(image_b64, user_prompt)
            elif VLM_MODEL.startswith("claude"):
                raw = await self._call_anthropic(image_b64, user_prompt)
            elif VLM_MODEL.startswith("gemini"):
                raw = await self._call_gemini(image_b64, user_prompt)
            else:
                raw = await self._call_ollama(image_b64, user_prompt)

            return self._parse_response(raw)

        except Exception as e:
            print(f"VLM_ERROR: {e}")
            return self._fallback_response(local_detections)

    # ── Prompt builder ──────────────────────────────────────────────────────────

    def _build_user_prompt(self, detections: list, context: dict) -> str:
        det_summary = ", ".join(
            f"{d.get('label','?')} ({int(d.get('conf', 0) * 100)}%)"
            for d in detections
        ) or "none"
        ctx_str = json.dumps(context) if context else "{}"
        return (
            f"Local YOLO detections: {det_summary}\n"
            f"Context metadata: {ctx_str}\n\n"
            "Analyse the image and return your JSON assessment."
        )

    # ── Backend implementations ──────────────────────────────────────────────────

    async def _call_openai(self, image_b64: str, user_prompt: str) -> str:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
                json={
                    "model": VLM_MODEL,
                    "messages": [
                        {"role": "system", "content": VLM_SYSTEM_PROMPT},
                        {"role": "user", "content": [
                            {"type": "text",       "text": user_prompt},
                            {"type": "image_url",  "image_url": {"url": f"data:image/jpeg;base64,{image_b64}"}},
                        ]},
                    ],
                    "max_tokens": 300,
                    "response_format": {"type": "json_object"},
                },
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"]

    async def _call_anthropic(self, image_b64: str, user_prompt: str) -> str:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": ANTHROPIC_KEY,
                    "anthropic-version": "2023-06-01",
                },
                json={
                    "model": VLM_MODEL,
                    "max_tokens": 300,
                    "system": VLM_SYSTEM_PROMPT,
                    "messages": [{"role": "user", "content": [
                        {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": image_b64}},
                        {"type": "text",  "text": user_prompt},
                    ]}],
                },
            )
            resp.raise_for_status()
            return resp.json()["content"][0]["text"]

    async def _call_ollama(self, image_b64: str, user_prompt: str) -> str:
        """Local VLM via Ollama (e.g. llava, bakllava, moondream)."""
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(
                f"{OLLAMA_BASE_URL}/api/generate",
                json={
                    "model":  VLM_MODEL,
                    "prompt": f"{VLM_SYSTEM_PROMPT}\n\n{user_prompt}",
                    "images": [image_b64],
                    "stream": False,
                    "format": "json",
                },
            )
            resp.raise_for_status()
            return resp.json()["response"]

    async def _call_gemini(self, image_b64: str, user_prompt: str) -> str:
        google_key = os.getenv("GOOGLE_API_KEY", "")
        model_name = VLM_MODEL  # e.g. "gemini-1.5-flash"
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={google_key}",
                json={
                    "system_instruction": {"parts": [{"text": VLM_SYSTEM_PROMPT}]},
                    "contents": [{"parts": [
                        {"text": user_prompt},
                        {"inline_data": {"mime_type": "image/jpeg", "data": image_b64}},
                    ]}],
                    "generationConfig": {"responseMimeType": "application/json", "maxOutputTokens": 300},
                },
            )
            resp.raise_for_status()
            return resp.json()["candidates"][0]["content"]["parts"][0]["text"]

    # ── Response parser ──────────────────────────────────────────────────────────

    def _parse_response(self, raw: str) -> dict:
        try:
            data = json.loads(raw.strip())
            # Enforce valid severity
            severity = str(data.get("severity", "Low")).strip().capitalize()
            if severity not in ("High", "Medium", "Low"):
                severity = "Low"
            return {
                "should_alert": bool(data.get("should_alert", False)),
                "severity":     severity,
                "type":         str(data.get("type", "Unknown"))[:60],
                "description":  str(data.get("description", ""))[:200],
                "confidence":   float(data.get("confidence", 0.5)),
                "reasoning":    str(data.get("reasoning", ""))[:300],
            }
        except Exception as e:
            print(f"VLM_PARSE_ERROR: {e} | raw={raw[:100]}")
            return self._fallback_response([])

    def _fallback_response(self, detections: list) -> dict:
        return {
            "should_alert": len(detections) > 0,
            "severity":     "Medium" if detections else "Low",
            "type":         detections[0].get("label", "Unknown") if detections else "Unknown",
            "description":  "VLM unavailable — local detection only",
            "confidence":   0.5,
            "reasoning":    "Fallback: VLM call failed",
        }


# Singleton instance
vlm_service = VLMService()