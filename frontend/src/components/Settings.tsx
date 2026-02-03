import { useEffect, useState } from "react";
import { AlertCircleIcon, XMarkIcon } from "@/components/ui/icons";
import { ConfirmDialog, TokenRevealModal } from "@/components/ui";
import { useConfirmDialog } from "@/hooks/useConfirmDialog";
import { type APIKey, type Project, projectsApi } from "@/api";

interface NewKeyResult {
  id: string;
  name: string;
  plainKey: string;
  keyPrefix: string;
}

export default function Settings() {
  const { showConfirm, confirmState, handleConfirm, handleCancel } =
    useConfirmDialog();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [apiKeys, setApiKeys] = useState<APIKey[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);

  const [showProjectForm, setShowProjectForm] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [showKeyForm, setShowKeyForm] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [newKeyResult, setNewKeyResult] = useState<NewKeyResult | null>(null);

  async function loadProjects() {
    setLoading(true);
    setError(null);
    try {
      const response = await projectsApi.list();
      setProjects(response.projects);
      if (response.projects.length > 0 && !selectedProject) {
        setSelectedProject(response.projects[0]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load projects");
    } finally {
      setLoading(false);
    }
  }

  async function loadAPIKeys(projectId: string) {
    setKeysLoading(true);
    try {
      const response = await projectsApi.listAPIKeys(projectId);
      setApiKeys(response.apiKeys);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load API keys");
    } finally {
      setKeysLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProject) {
      loadAPIKeys(selectedProject.id);
    }
  }, [selectedProject]);

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    try {
      const project = await projectsApi.create({
        name: projectName,
        slug: projectSlug || undefined,
      });
      setProjects([...projects, project]);
      setSelectedProject(project);
      setShowProjectForm(false);
      setProjectName("");
      setProjectSlug("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create project");
    }
  }

  async function handleUpdateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProject) return;
    try {
      const updated = await projectsApi.update(editingProject.id, {
        name: projectName,
        slug: projectSlug || undefined,
      });
      setProjects(projects.map((p) => (p.id === updated.id ? updated : p)));
      if (selectedProject?.id === updated.id) {
        setSelectedProject(updated);
      }
      setEditingProject(null);
      setProjectName("");
      setProjectSlug("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update project");
    }
  }

  async function handleDeleteProject(id: string) {
    const confirmed = await showConfirm({
      title: "Delete Project",
      message:
        "Are you sure you want to delete this project? All API keys will be deleted.",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await projectsApi.delete(id);
      const remaining = projects.filter((p) => p.id !== id);
      setProjects(remaining);
      if (selectedProject?.id === id) {
        setSelectedProject(remaining[0] || null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete project");
    }
  }

  async function handleCreateAPIKey(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProject) return;
    try {
      const result = await projectsApi.createAPIKey(selectedProject.id, {
        name: keyName,
      });
      setNewKeyResult(result);
      setShowKeyForm(false);
      setKeyName("");
      // Reload keys to show the new one
      loadAPIKeys(selectedProject.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create API key");
    }
  }

  async function handleRevokeKey(keyId: string) {
    if (!selectedProject) return;
    const confirmed = await showConfirm({
      title: "Revoke API Key",
      message: "Are you sure you want to revoke this API key?",
      confirmText: "Revoke",
      variant: "warning",
    });
    if (!confirmed) return;
    try {
      await projectsApi.revokeAPIKey(selectedProject.id, keyId);
      setApiKeys(
        apiKeys.map((k) => (k.id === keyId ? { ...k, isRevoked: true } : k)),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to revoke API key");
    }
  }

  async function handleDeleteKey(keyId: string) {
    if (!selectedProject) return;
    const confirmed = await showConfirm({
      title: "Delete API Key",
      message: "Are you sure you want to permanently delete this API key?",
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await projectsApi.deleteAPIKey(selectedProject.id, keyId);
      setApiKeys(apiKeys.filter((k) => k.id !== keyId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete API key");
    }
  }

  function startEditProject(project: Project) {
    setEditingProject(project);
    setProjectName(project.name);
    setProjectSlug(project.slug);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="loader mx-auto"></div>
          <p className="mt-4 text-text-muted text-sm">Loading settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {}
      <div>
        <h2 className="text-xl font-semibold text-text-primary">Settings</h2>
        <p className="text-sm text-text-muted mt-1">
          Manage projects and API keys
        </p>
      </div>

      {}
      {error && (
        <div className="alert alert-error">
          <AlertCircleIcon className="w-4 h-4 text-accent-error flex-shrink-0" />
          <span className="text-text-secondary">{error}</span>
          <button
            onClick={() => setError(null)}
            className="ml-auto text-text-muted hover:text-text-primary"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {}
      <TokenRevealModal
        token={newKeyResult?.plainKey || ""}
        isOpen={!!newKeyResult}
        onClose={() => setNewKeyResult(null)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {}
        <div className="lg:col-span-1">
          <div className="card">
            <div className="p-4 border-b border-linear-border flex items-center justify-between">
              <h3 className="font-medium text-text-primary">Projects</h3>
              <button
                onClick={() => {
                  setShowProjectForm(true);
                  setEditingProject(null);
                  setProjectName("");
                  setProjectSlug("");
                }}
                className="btn btn-primary btn-sm"
              >
                New
              </button>
            </div>

            {showProjectForm || editingProject ? (
              <form
                onSubmit={
                  editingProject ? handleUpdateProject : handleCreateProject
                }
                className="p-4 space-y-3 border-b border-linear-border"
              >
                <div>
                  <label className="block text-xs text-text-muted mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="My Project"
                    className="input w-full"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-text-muted mb-1">
                    Slug (optional)
                  </label>
                  <input
                    type="text"
                    value={projectSlug}
                    onChange={(e) => setProjectSlug(e.target.value)}
                    placeholder="my-project"
                    className="input w-full"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm flex-1"
                  >
                    {editingProject ? "Update" : "Create"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProjectForm(false);
                      setEditingProject(null);
                    }}
                    className="btn btn-secondary btn-sm"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : null}

            <div className="divide-y divide-linear-border">
              {projects.length === 0 ? (
                <div className="p-4 text-center text-text-muted text-sm">
                  No projects yet
                </div>
              ) : (
                projects.map((project) => (
                  <div
                    key={project.id}
                    className={`p-3 cursor-pointer hover:bg-linear-bg-secondary transition-colors ${selectedProject?.id === project.id ? "bg-linear-bg-secondary" : ""}`}
                    onClick={() => setSelectedProject(project)}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-text-primary">
                          {project.name}
                        </div>
                        <div className="text-xs text-text-muted font-mono">
                          {project.slug}
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditProject(project);
                          }}
                          className="btn btn-ghost btn-sm"
                        >
                          Edit
                        </button>
                        {project.id !== "default" && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteProject(project.id);
                            }}
                            className="btn btn-ghost btn-sm text-accent-error"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {}
        <div className="lg:col-span-2">
          <div className="card">
            <div className="p-4 border-b border-linear-border flex items-center justify-between">
              <div>
                <h3 className="font-medium text-text-primary">API Keys</h3>
                {selectedProject && (
                  <p className="text-xs text-text-muted mt-0.5">
                    for {selectedProject.name}
                  </p>
                )}
              </div>
              {selectedProject && (
                <button
                  onClick={() => setShowKeyForm(true)}
                  className="btn btn-primary btn-sm"
                >
                  New Key
                </button>
              )}
            </div>

            {showKeyForm && selectedProject && (
              <form
                onSubmit={handleCreateAPIKey}
                className="p-4 border-b border-linear-border flex gap-3"
              >
                <input
                  type="text"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="Key name (e.g., production-agent)"
                  className="input flex-1"
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowKeyForm(false);
                    setKeyName("");
                  }}
                  className="btn btn-secondary btn-sm"
                >
                  Cancel
                </button>
              </form>
            )}

            {!selectedProject ? (
              <div className="p-8 text-center text-text-muted">
                Select a project to view its API keys
              </div>
            ) : keysLoading ? (
              <div className="p-8 text-center">
                <div className="loader mx-auto"></div>
              </div>
            ) : apiKeys.length === 0 ? (
              <div className="p-8 text-center">
                <div className="text-text-muted mb-4">No API keys yet</div>
                <button
                  onClick={() => setShowKeyForm(true)}
                  className="btn btn-primary btn-sm"
                >
                  Create your first API key
                </button>
              </div>
            ) : (
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Key Prefix</th>
                      <th>Created</th>
                      <th>Last Used</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apiKeys.map((key) => (
                      <tr key={key.id} className="group">
                        <td>
                          <span className="font-medium text-text-primary">
                            {key.name}
                          </span>
                        </td>
                        <td>
                          <span className="font-mono text-xs text-text-muted">
                            {key.keyPrefix}...
                          </span>
                        </td>
                        <td>
                          <span className="text-text-muted text-xs">
                            {new Date(key.createdAt).toLocaleDateString()}
                          </span>
                        </td>
                        <td>
                          <span className="text-text-muted text-xs">
                            {key.lastUsedAt
                              ? new Date(key.lastUsedAt).toLocaleDateString()
                              : "Never"}
                          </span>
                        </td>
                        <td>
                          {key.isRevoked ? (
                            <span className="status-badge">
                              <span className="status-dot status-dot-offline"></span>
                              <span className="text-accent-error text-xs">
                                Revoked
                              </span>
                            </span>
                          ) : (
                            <span className="status-badge">
                              <span className="status-dot status-dot-online"></span>
                              <span className="text-accent-success text-xs">
                                Active
                              </span>
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {!key.isRevoked && (
                              <button
                                onClick={() => handleRevokeKey(key.id)}
                                className="btn btn-ghost btn-sm text-accent-warning"
                              >
                                Revoke
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteKey(key.id)}
                              className="btn btn-ghost btn-sm text-accent-error"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {}
          {selectedProject && apiKeys.length > 0 && (
            <div className="card mt-4 p-4">
              <h4 className="font-medium text-text-primary mb-2">Usage</h4>
              <p className="text-sm text-text-muted mb-3">
                Use the API key in your Go application to push profiles:
              </p>
              <pre className="bg-linear-bg-secondary rounded-lg p-4 text-xs overflow-x-auto">
                {`import "github.com/yourorg/profer-agent"

agent := profer.NewAgent(profer.Config{
    ServerURL: "https://your-profer-server.com",
    APIKey:    "gp_proj_...", // Your API key
})
agent.Start()`}
              </pre>
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        {...confirmState}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </div>
  );
}
