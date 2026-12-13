import { createTaskAction } from "@/app/actions";
import { TaskBoard } from "@/app/_components/task-board";
import { listTasks } from "@/lib/tasks/api";

// The list is read from the API on every request, never cached (AC-001.4).
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const result = await listTasks();
  return (
    <main id="main-content">
      <section className="hero" aria-labelledby="hero-title">
        <h1 id="hero-title" className="hero-title">
          Tasks
        </h1>
      </section>
      <TaskBoard initialTasks={result.ok ? result.tasks : []} loadFailed={!result.ok} createTask={createTaskAction} />
    </main>
  );
}
