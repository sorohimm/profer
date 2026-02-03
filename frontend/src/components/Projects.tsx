import { useEffect, useState } from "react";
import { targetsApi } from "@/api/profiling/api";
import type { Target } from "@/api/profiling/types";
import { projectsApi } from "@/api/projects/api";
import type { Project } from "@/api/projects/types";
import {
  AlertCircleIcon,
  FolderIcon,
  PlusIcon,
  TargetIcon,
} from "@/components/ui/icons";
import {
  ConfirmDialog,
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from "@/components/ui";
import { useConfirmDialog } from "@/hooks/useConfirmDialog";

interface ProjectsProps {
  onSelectProject: (id: string) => void;
}

interface ProjectWithStats extends Project {
  targetCount: number;
}

function ProjectForm({
  project,
  isOpen,
  onSave,
  onClose,
}: {
  project: Project | null;
  isOpen: boolean;
  onSave: (project: Project) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(project?.name || "");
  const [slug, setSlug] = useState(project?.slug || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = !!project;

  // Reset form when project changes
  useEffect(() => {
    setName(project?.name || "");
    setSlug(project?.slug || "");
    setError(null);
  }, [project]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const data = { name, slug: slug || undefined };
      const result = isEdit
        ? await projectsApi.update(project.id, data)
        : await projectsApi.create(data);
      onSave(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save project");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm">
      <ModalHeader onClose={onClose}>
        <h3 className="text-base font-medium text-text-primary">
          {isEdit ? "Edit Project" : "Create Project"}
        </h3>
      </ModalHeader>

      <form onSubmit={handleSubmit}>
        <ModalBody className="space-y-4">
          {error && <div className="alert alert-error text-sm">{error}</div>}

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Project Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Project"
              className="input w-full"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Slug (optional)
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="my-project"
              className="input w-full"
            />
            <p className="text-xs text-text-muted mt-1">
              URL-friendly identifier. Auto-generated from name if empty.
            </p>
          </div>
        </ModalBody>

        <ModalFooter>
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn btn-primary">
            {loading ? (
              <span className="loader loader-sm" />
            ) : isEdit ? (
              "Save"
            ) : (
              "Create"
            )}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function ProjectCard({
  project,
  onSelect,
  onEdit,
  onDelete,
}: {
  project: ProjectWithStats;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="card p-4 cursor-pointer hover:border-accent-primary/30 transition-colors group"
      onClick={onSelect}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="w-10 h-10 rounded-lg bg-linear-surface-elevated flex items-center justify-center">
          <FolderIcon size={20} className="text-text-muted" />
        </div>
        <div
          className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={(e) => e.stopPropagation()}
        >
          <button onClick={onEdit} className="btn btn-ghost btn-sm text-xs">
            Edit
          </button>
          <button
            onClick={onDelete}
            className="btn btn-ghost btn-sm text-xs text-red-400 hover:text-red-300"
          >
            Delete
          </button>
        </div>
      </div>

      <h3 className="text-base font-medium text-text-primary mb-1">
        {project.name}
      </h3>
      <p className="text-xs text-text-muted font-mono mb-3">{project.slug}</p>

      <div className="flex items-center gap-4 text-xs text-text-secondary">
        <span className="flex items-center gap-1.5">
          <TargetIcon size={14} />
          {project.targetCount}{" "}
          {project.targetCount === 1 ? "target" : "targets"}
        </span>
        <span className="text-text-muted">
          Created {new Date(project.createdAt).toLocaleDateString()}
        </span>
      </div>
    </div>
  );
}

export default function Projects({ onSelectProject }: ProjectsProps) {
  const { showConfirm, confirmState, handleConfirm, handleCancel } =
    useConfirmDialog();
  const [projects, setProjects] = useState<ProjectWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  async function loadProjects() {
    setLoading(true);
    setError(null);
    try {
      const [projectsRes, targetsRes] = await Promise.all([
        projectsApi.list(),
        targetsApi.list(),
      ]);

      const targetCounts: Record<string, number> = {};
      targetsRes.targets.forEach((t: Target) => {
        targetCounts[t.projectId] = (targetCounts[t.projectId] || 0) + 1;
      });

      const projectsWithStats: ProjectWithStats[] = projectsRes.projects.map(
        (p) => ({
          ...p,
          targetCount: targetCounts[p.id] || 0,
        }),
      );

      setProjects(projectsWithStats);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load projects");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    const confirmed = await showConfirm({
      title: "Delete Project",
      message:
        "Are you sure you want to delete this project? All associated targets will be moved to the default project.",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await projectsApi.delete(id);
      setProjects(projects.filter((p) => p.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete project");
    }
  }

  function handleFormSave(project: Project) {
    if (editingProject) {
      setProjects(
        projects.map((p) => (p.id === project.id ? { ...p, ...project } : p)),
      );
    } else {
      setProjects([{ ...project, targetCount: 0 }, ...projects]);
    }
    setShowForm(false);
    setEditingProject(null);
  }

  useEffect(() => {
    loadProjects();
  }, []);

  return (
    <div className="space-y-6">
      {}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-text-primary">Projects</h2>
          <p className="text-sm text-text-muted mt-1">
            Organize your targets into projects
          </p>
        </div>
        <button
          onClick={() => {
            setEditingProject(null);
            setShowForm(true);
          }}
          className="btn btn-primary"
        >
          <PlusIcon size={16} />
          New Project
        </button>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircleIcon size={16} className="text-red-400 flex-shrink-0" />
          <span className="text-zinc-300">{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-center">
            <div className="loader mx-auto" />
            <p className="mt-4 text-zinc-500 text-sm">Loading projects...</p>
          </div>
        </div>
      ) : projects.length === 0 ? (
        <div className="card empty-state border border-zinc-800/50">
          <div className="empty-state-icon">
            <FolderIcon size={24} />
          </div>
          <h3 className="text-base font-medium text-text-primary mb-1">
            No projects yet
          </h3>
          <p className="text-sm text-zinc-500 mb-4">
            Create your first project to organize targets
          </p>
          <button
            onClick={() => {
              setEditingProject(null);
              setShowForm(true);
            }}
            className="btn btn-primary btn-sm"
          >
            Create Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onSelect={() => onSelectProject(project.id)}
              onEdit={() => {
                setEditingProject(project);
                setShowForm(true);
              }}
              onDelete={() => handleDelete(project.id)}
            />
          ))}
        </div>
      )}

      <ProjectForm
        isOpen={showForm}
        project={editingProject}
        onSave={handleFormSave}
        onClose={() => {
          setShowForm(false);
          setEditingProject(null);
        }}
      />
      <ConfirmDialog
        {...confirmState}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}
