import { NextResponse } from "next/server";
import { aiStudyPlanRequestSchema } from "@/schemas/study";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = aiStudyPlanRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid study plan request payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { examName, examDate, dailyAvailableHours, subjects, topics } = parsed.data;
    const today = new Date();
    const target = new Date(`${examDate}T23:59:59`);
    const daysAvailable = Math.max(
      1,
      Math.ceil((target.getTime() - today.getTime()) / 86400000)
    );

    const remainingTopics = topics.filter((t) => !t.completed);
    const weight = { hard: 3, medium: 2, easy: 1 };
    const prioritized = [...remainingTopics].sort(
      (a, b) => weight[b.difficulty] - weight[a.difficulty]
    );

    const schedule = prioritized.map((topic, idx) => {
      const dayOffset = Math.min(
        daysAvailable - 1,
        Math.floor((idx / Math.max(1, prioritized.length)) * Math.max(1, daysAvailable - 1))
      );
      const scheduled = new Date(today);
      scheduled.setDate(today.getDate() + dayOffset);
      return {
        title: `${examName}: ${topic.title}`,
        subject: subjects[0] || examName,
        recommendedDate: scheduled.toISOString().slice(0, 10),
        recommendedMinutes: Math.max(
          25,
          Math.min(Math.round(dailyAvailableHours * 60), Math.round(topic.estimatedHours * 60))
        ),
        difficulty: topic.difficulty,
      };
    });

    return NextResponse.json({
      source: "rule-based",
      note:
        "Generated using deterministic rule-based scheduling. Optional external LLM integration is disabled unless server-only GEMINI_API_KEY or OPENAI_API_KEY is configured.",
      daysAvailable,
      schedule,
    });
  } catch {
    return NextResponse.json({ error: "Could not parse request JSON." }, { status: 400 });
  }
}
