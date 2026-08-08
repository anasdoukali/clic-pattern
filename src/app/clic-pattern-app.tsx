"use client";

import { ChangeEvent, DragEvent, FormEvent, useEffect, useMemo, useState } from "react";

type User = {
  id: string;
  name: string;
  email: string;
};

type Project = {
  id: string;
  title: string;
  status: "Processing" | "Completed" | "Needs Revision" | string;
  instructions: string;
  templateName: string;
  imageNames: string[];
  pdfContent: string;
  createdAt: string;
  updatedAt: string;
};

type Revision = {
  id: string;
  cycle: number;
  comment: string;
  summary: string;
  createdAt: string;
};

const templates = [
  "Premium Technical Pattern Pack",
  "Factory Measurement & QC Sheet",
  "Luxury Textile Development Report",
  "Stitching and Construction Dossier",
];

const guestUserStorageKey = "clic-pattern-user";
const guestIdStorageKey = "clic-pattern-guest-id";

function isLocalId(id: string) {
  return id.startsWith("local-");
}

function createLocalUser(guestId: string): User {
  return {
    id: `local-${guestId}`,
    name: "Guest Studio",
    email: `guest-${guestId}@clic-pattern.local`,
  };
}

function createLocalProject(input: {
  title: string;
  instructions: string;
  templateName: string;
  imageNames: string[];
}): Project {
  const now = new Date().toISOString();

  return {
    id: `local-${crypto.randomUUID()}`,
    title: input.title,
    status: "Completed",
    instructions: input.instructions,
    templateName: input.templateName,
    imageNames: input.imageNames,
    pdfContent: "Blank PDF test document.",
    createdAt: now,
    updatedAt: now,
  };
}

function getProjectPdfUrl(project: Project) {
  return isLocalId(project.id) ? "/api/pdf/blank" : `/api/projects/${project.id}/pdf`;
}

export default function ClicPatternApp() {
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [templateName, setTemplateName] = useState(templates[0]);
  const [imageNames, setImageNames] = useState<string[]>([]);
  const [revisionComment, setRevisionComment] = useState("");
  const [toast, setToast] = useState("Ready to create standardized textile documentation.");
  const [loading, setLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const completionRate = useMemo(() => {
    if (!projects.length) return 0;
    return Math.round((projects.filter((project) => project.status === "Completed").length / projects.length) * 100);
  }, [projects]);

  useEffect(() => {
    const stored = window.localStorage.getItem(guestUserStorageKey);
    if (stored) {
      const parsed = JSON.parse(stored) as User;
      setUser(parsed);
      return;
    }

    void createGuestUser({ showLoading: false });
  }, []);

  useEffect(() => {
    if (user) void loadProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function loadProjects(query = search) {
    if (!user) return;
    if (isLocalId(user.id)) return;

    try {
      const response = await fetch(`/api/projects?userId=${user.id}&search=${encodeURIComponent(query)}`);
      const data = (await response.json()) as { projects?: Project[]; error?: string };
      if (data.projects) {
        setProjects(data.projects);
        if (!selectedProject && data.projects[0]) {
          await openProject(data.projects[0].id);
        }
      } else if (data.error) {
        setToast(data.error);
      }
    } catch {
      setToast("Database unavailable. Local test projects still work.");
    }
  }

  async function openProject(projectId: string) {
    if (isLocalId(projectId)) {
      const localProject = projects.find((project) => project.id === projectId);
      if (localProject) setSelectedProject(localProject);
      return;
    }

    try {
      const response = await fetch(`/api/projects/${projectId}`);
      const data = (await response.json()) as { project?: Project; revisions?: Revision[]; error?: string };
      if (data.project) {
        setSelectedProject(data.project);
        setRevisions(data.revisions ?? []);
      } else if (data.error) {
        setToast(data.error);
      }
    } catch {
      setToast("Could not open this project from the database.");
    }
  }

  async function createGuestUser({ showLoading = true } = {}) {
    let guestId = window.localStorage.getItem(guestIdStorageKey);
    if (!guestId) {
      guestId = crypto.randomUUID();
      window.localStorage.setItem(guestIdStorageKey, guestId);
    }

    try {
      if (showLoading) setLoading(true);
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Guest Studio",
          email: `guest-${guestId}@clic-pattern.local`,
        }),
      });
      const data = (await response.json()) as { user?: User; error?: string };

      if (data.user) {
        window.localStorage.setItem(guestUserStorageKey, JSON.stringify(data.user));
        setUser(data.user);
        setToast("Ready to create standardized textile documentation.");
      } else {
        const localUser = createLocalUser(guestId);
        window.localStorage.setItem(guestUserStorageKey, JSON.stringify(localUser));
        setUser(localUser);
        setToast("Database unavailable. Using a local test workspace.");
      }
    } catch {
      const localUser = createLocalUser(guestId);
      window.localStorage.setItem(guestUserStorageKey, JSON.stringify(localUser));
      setUser(localUser);
      setToast("Database unavailable. Using a local test workspace.");
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  async function ensureGuestUser() {
    if (user) return user;

    await createGuestUser();
    const stored = window.localStorage.getItem(guestUserStorageKey);
    return stored ? (JSON.parse(stored) as User) : null;
  }

  function handleFiles(files: FileList | null) {
    if (!files) return;
    const names = Array.from(files).map((file) => file.name);
    setImageNames((current) => Array.from(new Set([...current, ...names])));
    setToast(`${names.length} image reference${names.length === 1 ? "" : "s"} added.`);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    handleFiles(event.dataTransfer.files);
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setToast("Give your project a name.");
      return;
    }
    if (!instructions.trim()) {
      setToast("Add instructions so the AI can interpret your pattern.");
      return;
    }
    if (imageNames.length < 4) {
      setToast("Upload at least 4 images for reliable AI analysis.");
      return;
    }

    const activeUser = await ensureGuestUser();
    if (!activeUser) {
      setToast("Unable to prepare your workspace. Check the database connection and try again.");
      return;
    }

    setLoading(true);
    setToast("AI is analyzing images, interpreting instructions, and filling the PDF template...");
    const localProject = createLocalProject({ title, instructions, templateName, imageNames });

    try {
      if (isLocalId(activeUser.id)) {
        setProjects((current) => [localProject, ...current]);
        setSelectedProject(localProject);
        setRevisions([]);
        setToast("Blank PDF test generated locally.");
        return;
      }

      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: activeUser.id, title, instructions, templateName, imageNames }),
      });
      const data = (await response.json()) as { project?: Project; error?: string };

      if (data.project) {
        setProjects((current) => [data.project as Project, ...current]);
        await openProject(data.project.id);
        setToast("Professional PDF documentation generated successfully.");
      } else {
        setProjects((current) => [localProject, ...current]);
        setSelectedProject(localProject);
        setRevisions([]);
        setToast(data.error ? `${data.error} Using a local blank PDF test.` : "Blank PDF test generated locally.");
      }
    } catch {
      setProjects((current) => [localProject, ...current]);
      setSelectedProject(localProject);
      setRevisions([]);
      setToast("Database unavailable. Blank PDF test generated locally.");
    } finally {
      setLoading(false);
    }
  }

  async function reviseProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProject || !revisionComment.trim()) return;

    if (isLocalId(selectedProject.id)) {
      const revision: Revision = {
        id: `local-${crypto.randomUUID()}`,
        cycle: revisions.length + 1,
        comment: revisionComment,
        summary: `Local test revision applied: ${revisionComment.slice(0, 120)}`,
        createdAt: new Date().toISOString(),
      };
      const updatedProject = {
        ...selectedProject,
        updatedAt: new Date().toISOString(),
      };

      setSelectedProject(updatedProject);
      setProjects((current) => current.map((project) => (project.id === updatedProject.id ? updatedProject : project)));
      setRevisions((current) => [revision, ...current]);
      setRevisionComment("");
      setToast("Local test revision saved. The PDF remains blank until your real PDF API is connected.");
      return;
    }

    setLoading(true);
    setToast("Applying revision feedback and regenerating the PDF...");
    const response = await fetch(`/api/projects/${selectedProject.id}/revisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ comment: revisionComment }),
    });
    const data = (await response.json()) as { project?: Project; revision?: Revision; error?: string };
    setLoading(false);

    if (data.project) {
      setSelectedProject(data.project);
      setRevisionComment("");
      await openProject(data.project.id);
      await loadProjects();
      setToast("Revision applied. The PDF preview has been updated.");
    } else {
      setToast(data.error ?? "Revision failed.");
    }
  }

  async function duplicateProject(projectId: string) {
    if (isLocalId(projectId)) {
      const original = projects.find((project) => project.id === projectId);
      if (!original) return;
      const duplicated = {
        ...original,
        id: `local-${crypto.randomUUID()}`,
        title: `${original.title} - Copy`,
        status: "Needs Revision",
        updatedAt: new Date().toISOString(),
      };

      setProjects((current) => [duplicated, ...current]);
      setSelectedProject(duplicated);
      setRevisions([]);
      setToast("Project duplicated locally.");
      return;
    }

    setLoading(true);
    const response = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "duplicate" }),
    });
    const data = (await response.json()) as { project?: Project; error?: string };
    setLoading(false);
    if (data.project) {
      await loadProjects();
      await openProject(data.project.id);
      setToast("Project duplicated for a new revision path.");
    } else {
      setToast(data.error ?? "Could not duplicate project.");
    }
  }

  async function deleteProject(projectId: string) {
    if (isLocalId(projectId)) {
      setProjects((current) => current.filter((project) => project.id !== projectId));
      setSelectedProject((current) => (current?.id === projectId ? null : current));
      setRevisions([]);
      setToast("Project deleted from local dashboard.");
      return;
    }

    setLoading(true);
    await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
    setLoading(false);
    setSelectedProject((current) => (current?.id === projectId ? null : current));
    await loadProjects();
    setToast("Project deleted from dashboard.");
  }

  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await loadProjects(search);
  }

  const hasGeneratedPdf = Boolean(selectedProject && selectedProject.pdfContent);

  return (
    <main>
      <div className="min-h-screen overflow-hidden bg-[linear-gradient(135deg,#ffffff_0%,#fff7f7_48%,#f4f4f5_100%)] text-[#172033] transition-colors duration-500">
        <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(120deg,rgba(138,16,16,0.08)_0%,transparent_34%,rgba(17,24,39,0.06)_100%)]" />
        <div className="relative mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8">
          {/* Create + Dashboard */}
          <section className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
            <form className="rounded-[2rem] border border-white/70 bg-white/65 p-5 shadow-[0_24px_90px_-45px_rgba(17,24,39,0.42)] ring-1 ring-black/[0.03] backdrop-blur-2xl sm:p-6" id="create" onSubmit={createProject}>
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.26em] text-[#8a1010]">New project</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-tight">AI input console</h2>
                </div>
                <div className={`rounded-2xl px-4 py-3 text-sm font-medium ${imageNames.length >= 4 ? "bg-[#8a1010] text-white" : "bg-black/5 text-black"}`}>
                  {imageNames.length}/4 images
                </div>
              </div>

              <div className="grid gap-4">
                <label className="grid gap-2 text-sm font-medium">
                  Project name
                  <input className="rounded-2xl border border-white/70 bg-white/75 px-4 py-3 shadow-inner shadow-black/[0.02] outline-none transition focus:border-[#8a1010]" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Structured Overshirt Pattern Report" />
                </label>

                <label className="grid gap-2 text-sm font-medium">
                  AI instructions
                  <textarea className="min-h-36 rounded-2xl border border-white/70 bg-white/75 px-4 py-3 leading-7 shadow-inner shadow-black/[0.02] outline-none transition focus:border-[#8a1010]" value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Describe fabric, stitching, measurements, corrections or any additional information for the AI." />
                </label>

                <label className="grid gap-2 text-sm font-medium">
                  PDF template
                  <select className="rounded-2xl border border-white/70 bg-white/75 px-4 py-3 shadow-inner shadow-black/[0.02] outline-none transition focus:border-[#8a1010]" value={templateName} onChange={(event) => setTemplateName(event.target.value)}>
                    {templates.map((template) => <option key={template}>{template}</option>)}
                  </select>
                </label>

                <label
                  className={`group grid cursor-pointer place-items-center rounded-3xl border border-dashed p-6 text-center shadow-inner shadow-white/70 transition ${isDragging ? "border-[#8a1010] bg-[#8a1010]/[0.06]" : "border-black/15 bg-white/55 hover:border-[#8a1010]"}`}
                  onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                >
                  <input className="hidden" multiple type="file" accept="image/*" onChange={(event: ChangeEvent<HTMLInputElement>) => handleFiles(event.target.files)} />
                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#8a1010] text-2xl text-white transition group-hover:scale-105">⌁</div>
                  <p className="mt-3 font-semibold">Drag & drop textile images</p>
                  <p className="mt-1 text-sm text-black/60">Upload 4+ angles: front, back, construction details, texture closeups.</p>
                </label>

                {imageNames.length ? (
                  <div className="flex flex-wrap gap-2">
                    {imageNames.map((name) => (
                      <button className="rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs text-black/70 transition hover:border-[#8a1010] hover:text-[#8a1010]" key={name} type="button" onClick={() => setImageNames((current) => current.filter((item) => item !== name))}>
                        {name} ×
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-black/50">No images uploaded yet. Add at least four to generate a PDF.</p>
                )}

                <button className="rounded-2xl bg-[#8a1010] px-6 py-4 font-semibold text-white shadow-xl shadow-[#8a1010]/25 transition hover:-translate-y-0.5 hover:bg-[#6d0d0d] disabled:cursor-not-allowed disabled:opacity-60" disabled={loading}>
                  {loading ? "Processing AI workflow..." : "Generate PDF documentation"}
                </button>
              </div>
            </form>

            <section className="rounded-[2rem] border border-white/70 bg-white/65 p-5 shadow-[0_24px_90px_-45px_rgba(17,24,39,0.42)] ring-1 ring-black/[0.03] backdrop-blur-2xl sm:p-6" id="dashboard">
              <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.26em] text-[#8a1010]">Dashboard</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-tight">Project library</h2>
                </div>
                <div className="rounded-2xl bg-[#8a1010]/10 px-4 py-3 text-sm font-medium text-[#8a1010]">{completionRate}% completed</div>
              </div>

              <form className="mb-4 flex gap-2" onSubmit={submitSearch}>
                <input className="min-w-0 flex-1 rounded-2xl border border-white/70 bg-white/75 px-4 py-3 shadow-inner shadow-black/[0.02] outline-none focus:border-[#8a1010]" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects..." />
                <button className="rounded-2xl bg-[#111827] px-5 py-3 font-semibold text-white transition hover:bg-[#8a1010]">Search</button>
              </form>

              <div className="max-h-[620px] space-y-3 overflow-auto pr-1">
                {projects.length ? projects.map((project) => (
                  <article className={`rounded-3xl border p-4 backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-lg ${selectedProject?.id === project.id ? "border-[#8a1010] bg-[#8a1010]/[0.05]" : "border-white/70 bg-white/55"}`} key={project.id}>
                    <button className="w-full text-left" type="button" onClick={() => isLocalId(project.id) ? setSelectedProject(project) : openProject(project.id)}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-semibold tracking-tight">{project.title}</h3>
                          <p className="mt-1 text-sm text-black/60">{project.templateName} · {project.imageNames.length} images</p>
                        </div>
                        <StatusBadge status={project.status} />
                      </div>
                    </button>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <a className="rounded-full bg-[#8a1010] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#6d0d0d]" href={getProjectPdfUrl(project)} download>Download PDF</a>
                      <button className="rounded-full border border-black/10 px-3 py-1.5 text-xs font-medium transition hover:border-[#8a1010] hover:text-[#8a1010]" type="button" onClick={() => duplicateProject(project.id)}>Duplicate</button>
                      <button className="rounded-full border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-600 hover:text-white" type="button" onClick={() => deleteProject(project.id)}>Delete</button>
                    </div>
                  </article>
                )) : (
                  <div className="rounded-3xl border border-dashed border-black/20 p-8 text-center text-black/60">
                    No projects yet. Generate your first AI-powered pattern report.
                  </div>
                )}
              </div>
            </section>
          </section>

          {/* Review + Revision */}
          <section className="grid gap-6 xl:grid-cols-[1fr_0.75fr]" id="review">
            <div className="rounded-[2rem] border border-white/70 bg-white/65 p-5 shadow-[0_24px_90px_-45px_rgba(17,24,39,0.42)] ring-1 ring-black/[0.03] backdrop-blur-2xl sm:p-6">
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.26em] text-[#8a1010]">PDF review</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-tight">Generated document</h2>
                </div>
                {selectedProject ? <StatusBadge status={selectedProject.status} /> : null}
              </div>

              {selectedProject ? (
                <div className="overflow-hidden rounded-3xl border border-white/70 bg-white/60 shadow-inner shadow-black/[0.04]">
                  <iframe className="h-[620px] w-full" key={`${selectedProject.id}-${selectedProject.updatedAt}`} src={getProjectPdfUrl(selectedProject)} title="Generated CLIC PATTERN PDF" />
                </div>
              ) : (
                <div className="grid h-[620px] place-items-center rounded-3xl border border-dashed border-black/15 bg-white/45 text-center backdrop-blur-xl">
                  <div>
                    <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-[#8a1010] text-3xl text-white">⌘</div>
                    <p className="mt-4 font-semibold">No PDF yet</p>
                    <p className="mt-1 text-sm text-black/60">Create a project to generate and preview documentation.</p>
                  </div>
                </div>
              )}
            </div>

            {/* Revision Studio — only after a PDF is created */}
            {hasGeneratedPdf ? (
              <aside className="rounded-[2rem] border border-white/70 bg-white/65 p-5 shadow-[0_24px_90px_-45px_rgba(17,24,39,0.42)] ring-1 ring-black/[0.03] backdrop-blur-2xl sm:p-6">
                <p className="text-sm font-semibold uppercase tracking-[0.26em] text-[#8a1010]">Claude revision chat</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight">Revision studio</h2>
                <p className="mt-2 text-sm text-black/60">Tell Claude what to change and the document source will be regenerated.</p>

                <form className="mt-5 grid gap-3" onSubmit={reviseProject}>
                  <textarea className="min-h-36 rounded-2xl border border-white/70 bg-white/75 px-4 py-3 leading-7 shadow-inner shadow-black/[0.02] outline-none focus:border-[#8a1010]" value={revisionComment} onChange={(event) => setRevisionComment(event.target.value)} placeholder="Ask Claude for a change, e.g. Correct sleeve measurement tolerance to +/-2 mm and emphasize reinforced seam at shoulder." />
                  <button className="rounded-2xl bg-[#8a1010] px-5 py-3 font-semibold text-white shadow-lg shadow-[#8a1010]/25 transition hover:bg-[#6d0d0d] disabled:opacity-50" disabled={loading}>{loading ? "Asking Claude..." : "Send to Claude"}</button>
                </form>

                <div className="mt-6 space-y-3">
                  <h3 className="font-semibold">Revision history</h3>
                  {revisions.length ? revisions.map((revision) => (
                    <div className="rounded-3xl border border-white/70 bg-white/55 p-4 backdrop-blur-xl" key={revision.id}>
                      <p className="text-sm font-semibold text-[#8a1010]">Cycle {revision.cycle}</p>
                      <p className="mt-1 text-sm text-black/70">{revision.summary}</p>
                    </div>
                  )) : (
                    <p className="rounded-3xl border border-dashed border-black/20 p-5 text-sm text-black/60">No revisions yet. Add feedback after reviewing the generated PDF.</p>
                  )}
                </div>
              </aside>
            ) : (
              <aside className="rounded-[2rem] border border-dashed border-black/15 bg-white/50 p-6 text-center shadow-[0_24px_90px_-45px_rgba(17,24,39,0.42)] backdrop-blur-2xl">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-[#111827] text-white">✦</div>
                <p className="mt-4 text-sm font-semibold uppercase tracking-[0.24em] text-[#8a1010]">Revision studio locked</p>
                <p className="mt-2 text-sm text-black/60">Generate your PDF first. Once the document is ready, this panel will unlock so you can submit corrections and regenerate the file with AI.</p>
              </aside>
            )}
          </section>

          {/* Footer */}
          <footer className="flex flex-col gap-3 rounded-[2rem] border border-white/70 bg-white/55 p-5 text-sm text-black/60 shadow-[0_24px_90px_-50px_rgba(17,24,39,0.35)] backdrop-blur-2xl sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <ClicLogo className="h-7 w-auto opacity-90" />
              <span>© 2026 CLIC PATTERN — Premium AI for textile documentation.</span>
            </div>
            <p>{toast}</p>
          </footer>
        </div>

        {loading ? (
          <div className="fixed bottom-5 right-5 rounded-3xl border border-black/10 bg-white/95 p-4 shadow-2xl shadow-[#8a1010]/20 backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-black/20 border-t-[#8a1010]" />
              <p className="text-sm font-medium">{toast}</p>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles = status === "Completed"
    ? "bg-emerald-500/10 text-emerald-700"
    : status === "Processing"
      ? "bg-sky-500/10 text-sky-700"
      : "bg-[#8a1010]/10 text-[#8a1010]";

  return <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${styles}`}>{status}</span>;
}

/**
 * CLIC PATTERN logo — recreated as SVG.
 * - CLIC wordmark in black
 * - Small "spark" marks in the top-left (three lines)
 * - "PATTERN" subline
 * - Deep red underline bar
 */
function ClicLogo({ className = "h-10 w-auto" }: { className?: string }) {
  return (
    <svg
      aria-label="CLIC PATTERN"
      className={className}
      viewBox="0 0 260 120"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
    >
      {/* Sparks / stitch marks */}
      <g stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <line x1="18" y1="18" x2="24" y2="34" />
        <line x1="38" y1="14" x2="34" y2="32" />
        <line x1="8" y1="36" x2="26" y2="42" />
        <line x1="10" y1="54" x2="26" y2="48" />
      </g>

      {/* CLIC wordmark */}
      <text
        x="52"
        y="66"
        fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
        fontWeight="900"
        fontSize="60"
        letterSpacing="-2"
        fill="currentColor"
      >
        CLIC
      </text>

      {/* PATTERN subline */}
      <text
        x="52"
        y="98"
        fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
        fontWeight="700"
        fontSize="22"
        letterSpacing="3"
        fill="currentColor"
      >
        PATTERN
      </text>

      {/* Deep red underline */}
      <rect x="52" y="108" width="200" height="6" rx="1" fill="#8a1010" />
    </svg>
  );
}
