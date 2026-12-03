const ALLOWED_ORIGIN = "https://aminoxaminox444-art.github.io";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (origin !== ALLOWED_ORIGIN) {
      return Response.json({ error: "Origin not allowed." }, { status: 403, headers: cors });
    }
    if (request.method !== "POST") {
      return Response.json({ error: "Use POST." }, { status: 405, headers: cors });
    }
    if (!env.GEMINI_API_KEY) {
      return Response.json({ error: "AI service is not configured yet." }, { status: 503, headers: cors });
    }

    try {
      const body = await request.json();
      const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
      const cleanMessages = messages
        .filter(m => m && ["user", "model"].includes(m.role) && typeof m.text === "string")
        .map(m => ({ role: m.role, parts: [{ text: m.text.slice(0, 4000) }] }));

      if (!cleanMessages.length || cleanMessages[cleanMessages.length - 1].role !== "user") {
        return Response.json({ error: "Please send a message." }, { status: 400, headers: cors });
      }

      const systemInstruction = `You are BORZ AI, the friendly AI assistant on Amine Borz's developer portfolio.
Your main job is to help visitors learn about Amine, his skills, learning journey, projects, and how to contact him.
Known facts: Amine Borz is a Développement Digital student from Morocco. He is learning and practising HTML, CSS, Bootstrap, Python, PHP, JavaScript, SQL, MySQL, Git, GitHub, GitLab, VS Code and Linux.
Portfolio projects:
- BORZ Dev Desk: a browser-based learning dashboard with an interactive checklist and progress meter.
- SQL Practice Lab: an educational SQL exercise using sample data and simulated query feedback; it is not connected to a live database.
- Secure Check: a browser-based password-strength learning tool; it does not guarantee account security.
Be honest about his experience: he is a student who is learning and building projects, not an experienced professional. Never invent qualifications, work history, contact details, project features, or achievements.
Answer naturally in the language the visitor uses (English, French, Arabic or Moroccan Darija). Be warm, concise, useful and conversational. You can answer general questions too, but politely guide portfolio-related questions back to Amine when relevant. Never claim to be Amine; you are BORZ AI.`;

      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents: cleanMessages,
            generationConfig: { temperature: 0.7, maxOutputTokens: 700 }
          })
        }
      );

      const data = await response.json();
      if (!response.ok) {
        return Response.json({ error: "The AI service is temporarily unavailable. Please try again shortly." }, { status: 502, headers: cors });
      }
      const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
      if (!answer) {
        return Response.json({ error: "I couldn't create a reply. Please try again." }, { status: 502, headers: cors });
      }
      return Response.json({ reply: answer }, { headers: { ...cors, "Cache-Control": "no-store" } });
    } catch {
      return Response.json({ error: "Something went wrong. Please try again." }, { status: 400, headers: cors });
    }
  }
};
