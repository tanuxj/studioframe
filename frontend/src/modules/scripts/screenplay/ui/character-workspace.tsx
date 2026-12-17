"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleUserRound,
  Copy,
  Ellipsis,
  Film,
  GripVertical,
  ImagePlus,
  Lightbulb,
  ListFilter,
  LoaderCircle,
  MapPin,
  MessageSquare,
  Network,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, menuSeparator } from "@/components/ui/menu";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { AutoGrowingTextarea } from "@/components/forms/auto-growing-textarea";
import { uploadFile } from "@/modules/media/ui/upload-client";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import { normalizeCue } from "@/modules/scripts/screenplay/outline";
import {
  characterDirectory,
  characterSceneAppearances,
  createCharacter,
  duplicateStudioCharacter,
  removeStudioCharacter,
  renameStudioCharacter,
  updateCharacter,
} from "@/modules/scripts/screenplay/characters";
import { SharedCharacterNote } from "./shared-character-note";
import { CharacterRelationships } from "./character-relationships";
import { CharacterNotebookView } from "./character-notebook";
import type { CharacterNotebook } from "./use-character-notebook";
import type { SaveStatus } from "./use-screenplay";
import {
  DEVELOPMENT_GROUPS,
  IDENTITY_FIELDS,
  STORY_ROLES,
  type ProfileField,
} from "./character-fields";
import styles from "./character-studio.module.css";
export { PROFILE_LABELS } from "./character-fields";

const TABS = [
  { id: "overview", label: "Overview", icon: CircleUserRound },
  { id: "development", label: "Development", icon: BookOpen },
  { id: "relationships", label: "Relationships", icon: Network },
  { id: "appearances", label: "Appearances", icon: Film },
  { id: "notes", label: "Notes", icon: NotebookPen },
] as const;
type Tab = (typeof TABS)[number]["id"];
const subscribe = (fn: () => void) => {
  const q = window.matchMedia("(max-width:1050px)");
  q.addEventListener("change", fn);
  return () => q.removeEventListener("change", fn);
};
const narrowSnapshot = () => window.matchMedia("(max-width:1050px)").matches;
const serverSnapshot = () => false;
const humanName = (name: string) =>
  name.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());
function Avatar({
  name,
  referenceId,
  large = false,
}: {
  name: string;
  referenceId?: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className={large ? styles.portrait : styles.avatar}
      data-tone={name.charCodeAt(0) % 4}
    >
      {referenceId && !failed ? (
        <Image
          unoptimized
          width={84}
          height={84}
          src={`/api/media/${referenceId}/download`}
          alt={`${name} reference`}
          onError={() => setFailed(true)}
        />
      ) : (
        name[0]
      )}
    </span>
  );
}
function InlineName({
  name,
  editable,
  onRename,
}: {
  name: string;
  editable: boolean;
  onRename: (value: string) => boolean;
}) {
  const [value, setValue] = useState(name),
    [error, setError] = useState(false);
  const submit = () => {
    if (normalizeCue(value) === name) {
      setValue(name);
      setError(false);
      return;
    }
    if (onRename(value)) setError(false);
    else setError(true);
  };
  return (
    <div className={styles.nameField}>
      <input
        aria-label="Character name"
        value={value}
        maxLength={60}
        disabled={!editable}
        onChange={(e) => {
          setValue(e.target.value);
          setError(false);
        }}
        onBlur={submit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setValue(name);
            setError(false);
            e.currentTarget.blur();
          }
        }}
      />
      {error && (
        <span role="alert">Choose a unique name, up to 60 characters.</span>
      )}
    </div>
  );
}

export function CharacterWorkspace({
  doc,
  editable,
  onChange,
  onWrite,
  selected,
  onSelect,
  projectId,
  status,
  onSave,
  notebook,
}: {
  doc: ScreenplayDoc;
  editable: boolean;
  onChange: (doc: ScreenplayDoc) => void;
  onWrite: (id: string) => void;
  selected: string | null;
  onSelect: (name: string) => void;
  projectId: string;
  status: SaveStatus;
  onSave: () => Promise<boolean>;
  notebook: CharacterNotebook;
}) {
  const [tab, setTab] = useState<Tab>("overview"),
    [query, setQuery] = useState(""),
    [role, setRole] = useState(""),
    [sort, setSort] = useState("story"),
    [filters, setFilters] = useState(false);
  const [navOpen, setNavOpen] = useState(true),
    [navDrawer, setNavDrawer] = useState(false),
    [inspector, setInspector] = useState(false);
  const [adding, setAdding] = useState(false),
    [newName, setNewName] = useState(""),
    [newRole, setNewRole] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null),
    [shared, setShared] = useState(false),
    [reference, setReference] = useState(false),
    [referenceBusy, setReferenceBusy] = useState(false),
    [referenceError, setReferenceError] = useState<string | null>(null),
    [prompts, setPrompts] = useState(false);
  const docRef = useRef(doc),
    fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);
  const narrow = useSyncExternalStore(
      subscribe,
      narrowSnapshot,
      serverSnapshot,
    ),
    tabId = useId();
  const directory = useMemo(
    () =>
      characterDirectory(doc).map((c) => ({
        ...c,
        appearances: characterSceneAppearances(doc, c.name),
      })),
    [doc],
  );
  const character = directory.find((c) => c.name === selected) ?? directory[0],
    active = character?.name,
    profile = character?.profile ?? {};
  const appearances = character?.appearances ?? [],
    included = appearances.filter((a) => a.participation !== "absent"),
    links = (doc.workspace?.relationships ?? []).filter(
      (r) => r.from === active || r.to === active,
    );
  const filtered = directory.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) &&
      (!role || c.profile.role === role),
  );
  const visible =
    sort === "alphabetical"
      ? [...filtered].sort((a, b) => a.name.localeCompare(b.name))
      : filtered;
  const roles = [
    ...new Set(
      directory.map((c) => c.profile.role).filter((r): r is string => !!r),
    ),
  ].sort();
  const hidden = characterDirectory(doc, true).filter((c) => c.profile.hidden);
  const select = (name: string) => {
    onSelect(name);
    setNavDrawer(false);
  };
  const patch = (key: ProfileField, value: string) => {
    if (active && editable)
      onChange(updateCharacter(doc, active, { [key]: value }));
  };
  const create = () => {
    if (!editable) return;
    const next = createCharacter(doc, newName, newRole);
    if (!next) return;
    onChange(next);
    select(normalizeCue(newName));
    setTab("overview");
    setAdding(false);
    setNewName("");
    setNewRole("");
  };
  const duplicate = (name: string) => {
    const next = duplicateStudioCharacter(doc, name);
    if (!next) return;
    onChange(next.doc);
    select(next.name);
    setTab("overview");
  };
  const move = (id: string, before: string) => {
    if (
      !editable ||
      id === before ||
      !directory.some((c) => c.id === id) ||
      !directory.some((c) => c.id === before)
    )
      return;
    const order = directory.map((c) => c.id).filter((c) => c !== id);
    order.splice(Math.max(0, order.indexOf(before)), 0, id);
    onChange({
      ...doc,
      workspace: { ...doc.workspace, characterOrder: order },
    });
    setSort("story");
  };
  const step = (name: string, direction: number) => {
    const order = directory.map((c) => c.id),
      at = directory.findIndex((c) => c.name === name),
      target = at + direction;
    if (target < 0 || target >= order.length) return;
    [order[at], order[target]] = [order[target], order[at]];
    onChange({
      ...doc,
      workspace: { ...doc.workspace, characterOrder: order },
    });
    setSort("story");
  };
  const rename = (value: string) => {
    if (!active || !editable) return false;
    const next = renameStudioCharacter(doc, active, value);
    if (!next) return false;
    onChange(next);
    onSelect(normalizeCue(value));
    return true;
  };
  const uploadReference = async (file?: File) => {
    if (!file || !active || !editable) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1048576
    ) {
      setReferenceError("Choose a JPG, PNG, or WebP image under 5 MB.");
      return;
    }
    const target = active;
    setReferenceBusy(true);
    setReferenceError(null);
    try {
      const asset = await uploadFile(file, "media");
      onChange(
        updateCharacter(docRef.current, target, { referenceId: asset.id }),
      );
      setReference(false);
    } catch (e) {
      setReferenceError(
        e instanceof Error ? e.message : "The reference could not be uploaded.",
      );
    } finally {
      setReferenceBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };
  const writingField = (
    key: ProfileField,
    label: string,
    prompt: string,
    rows = 4,
  ) => (
    <Field key={key} label={label}>
      <Textarea
        rows={rows}
        className={styles.writingField}
        value={profile[key] ?? ""}
        maxLength={10000}
        disabled={!editable}
        placeholder={prompt}
        onChange={(e) => patch(key, e.target.value)}
      />
    </Field>
  );
  const navigator = (
    <nav className={styles.navigator} aria-label="Character navigator">
      <header>
        <div>
          <Users size={16} />
          <strong>Characters</strong>
          <span>{directory.length}</span>
        </div>
        <IconButton
          label="Collapse character navigator"
          onClick={() => (narrow ? setNavDrawer(false) : setNavOpen(false))}
        >
          <PanelLeftClose size={16} />
        </IconButton>
      </header>
      <div className={styles.navigatorTools}>
        <label className={styles.search}>
          <Search size={15} />
          <input
            aria-label="Search characters"
            placeholder="Find a character…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <IconButton
          label="Filter and sort characters"
          active={filters}
          onClick={() => setFilters((v) => !v)}
        >
          <ListFilter size={16} />
        </IconButton>
      </div>
      {filters && (
        <div className={styles.navigatorFilters}>
          <Select
            aria-label="Filter characters by role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="">Every story role</option>
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
          <Select
            aria-label="Sort characters"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="story">Custom order</option>
            <option value="alphabetical">Alphabetically</option>
          </Select>
        </div>
      )}
      {editable && (
        <button
          type="button"
          className={styles.addCharacter}
          aria-label="Add character"
          onClick={() => setAdding(true)}
        >
          <Plus size={15} />
          Add character<span>+</span>
        </button>
      )}
      <div className={styles.characterList}>
        {visible.map((c) => (
          <div
            key={c.id}
            className={styles.characterItem}
            data-selected={c.name === active}
            draggable={editable && sort === "story"}
            onDragStart={(e) =>
              e.dataTransfer.setData("application/studioframe-character", c.id)
            }
            onDragOver={(e) => {
              if (editable && sort === "story") e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              move(
                e.dataTransfer.getData("application/studioframe-character"),
                c.id,
              );
            }}
          >
            <button
              type="button"
              aria-current={active === c.name ? "true" : undefined}
              onClick={() => select(c.name)}
            >
              <Avatar
                key={c.profile.referenceId}
                name={c.name}
                referenceId={c.profile.referenceId}
              />
              <span>
                <strong>{humanName(c.name)}</strong>
                <small>
                  {c.profile.role || "Character"}
                  <span>·</span>
                  {
                    c.appearances.filter((a) => a.participation !== "absent")
                      .length
                  }{" "}
                  scenes
                </small>
              </span>
            </button>
            {editable && (
              <Menu
                label={`Actions for ${c.name}`}
                trigger={<Ellipsis size={15} />}
                entries={[
                  {
                    kind: "item",
                    label: "Duplicate character",
                    disabled:
                      Object.keys(doc.workspace?.characters ?? {}).length >=
                      500,
                    icon: <Copy size={14} />,
                    onSelect: () => duplicate(c.name),
                  },
                  {
                    kind: "item",
                    label: "Move up",
                    icon: <ArrowUp size={14} />,
                    disabled: directory[0]?.id === c.id,
                    onSelect: () => step(c.name, -1),
                  },
                  {
                    kind: "item",
                    label: "Move down",
                    icon: <ArrowDown size={14} />,
                    disabled: directory.at(-1)?.id === c.id,
                    onSelect: () => step(c.name, 1),
                  },
                  menuSeparator,
                  {
                    kind: "item",
                    label: "Delete character",
                    icon: <Trash2 size={14} />,
                    onSelect: () => setDeleting(c.name),
                  },
                ]}
              />
            )}
          </div>
        ))}
        {!visible.length && (
          <div className={styles.navigatorEmpty}>
            <Users size={23} strokeWidth={1.4} />
            <p>
              {directory.length
                ? "No characters match your search."
                : "Your story starts with someone."}
            </p>
            {directory.length > 0 ? (
              <button
                onClick={() => {
                  setQuery("");
                  setRole("");
                }}
              >
                Clear filters
              </button>
            ) : (
              editable && (
                <button onClick={() => setAdding(true)}>
                  Add your first character
                </button>
              )
            )}
          </div>
        )}
      </div>
      <footer>
        <span>
          <span className={styles.connectedDot} />
          {directory.length} {directory.length === 1 ? "person" : "people"} in
          this story
        </span>
        {editable && hidden.length > 0 && (
          <button
            onClick={() => {
              let next = doc;
              for (const c of hidden)
                next = updateCharacter(next, c.name, { hidden: false });
              onChange(next);
            }}
          >
            Restore removed profiles ({hidden.length})
          </button>
        )}
        <p>
          <GripVertical size={12} />
          Drag to arrange your cast.
        </p>
      </footer>
    </nav>
  );
  const inspectorContent = character && (
    <aside className={styles.inspector} aria-label="Character summary">
      <header>
        <strong>At a glance</strong>
        <IconButton
          label="Close character summary"
          onClick={() => setInspector(false)}
        >
          <X size={16} />
        </IconButton>
      </header>
      <div className={styles.inspectorIdentity}>
        <Avatar name={active!} referenceId={profile.referenceId} />
        <h3>{humanName(active!)}</h3>
        <p>{profile.role || "A person in your story"}</p>
      </div>
      <div className={styles.statistics}>
        <div>
          <strong>{included.length}</strong>
          <span>scenes</span>
        </div>
        <div>
          <strong>{character.dialogueCount}</strong>
          <span>dialogue cues</span>
        </div>
        <div>
          <strong>{links.length}</strong>
          <span>connections</span>
        </div>
      </div>
      <h4>Story essentials</h4>
      <p>
        {profile.description ||
          "Start with a description. The details will follow."}
      </p>
      {profile.want && (
        <>
          <h4>Wants</h4>
          <p>{profile.want}</p>
        </>
      )}
      {profile.need && (
        <>
          <h4>Needs</h4>
          <p>{profile.need}</p>
        </>
      )}
      <h4>First appearance</h4>
      {included[0] ? (
        <button
          className={styles.sceneShortcut}
          onClick={() => onWrite(included[0].id)}
        >
          <Film size={14} />
          <span>
            Scene {included[0].number}
            <small>{included[0].location}</small>
          </span>
          <ArrowUpRight size={14} />
        </button>
      ) : (
        <p>Still waiting for their entrance.</p>
      )}
      <h4>Connected characters</h4>
      {links.length ? (
        links.map((r) => {
          const other = r.from === active ? r.to : r.from;
          return (
            <button
              key={r.id}
              className={styles.relatedPerson}
              onClick={() => {
                select(other);
                setTab("overview");
              }}
            >
              <Avatar name={other} />
              <span>
                {humanName(other)}
                <small>{r.type || r.label}</small>
              </span>
              <ArrowRight size={13} />
            </button>
          );
        })
      ) : (
        <p>Connections will appear here.</p>
      )}
    </aside>
  );
  return (
    <section
      className={styles.studio}
      aria-label="Character workspace"
      style={
        {
          "--character-columns": `${navOpen && !narrow ? "240px " : ""}minmax(0,1fr)${inspector && !narrow ? " 280px" : ""}`,
        } as React.CSSProperties
      }
    >
      {navOpen && !narrow && navigator}
      <main className={styles.main}>
        {!character && (
          <div className={styles.studioBar}>
            <div>
              {(!navOpen || narrow) && (
                <IconButton
                  label="Open character navigator"
                  onClick={() =>
                    narrow ? setNavDrawer(true) : setNavOpen(true)
                  }
                >
                  <PanelLeftOpen size={17} />
                </IconButton>
              )}
              <span>Characters</span>
            </div>
          </div>
        )}
        {character ? (
          <>
            <header className={styles.profileHeader}>
              {(!navOpen || narrow) && (
                <IconButton
                  label="Open character navigator"
                  className={styles.navigatorToggle}
                  onClick={() =>
                    narrow ? setNavDrawer(true) : setNavOpen(true)
                  }
                >
                  <PanelLeftOpen size={17} />
                </IconButton>
              )}
              <button
                type="button"
                className={styles.portraitButton}
                disabled={!editable}
                aria-label="Change character reference"
                onClick={() => setReference(true)}
              >
                <Avatar
                  key={`${character.id}-${profile.referenceId}`}
                  name={active!}
                  referenceId={profile.referenceId}
                  large
                />
                {editable && (
                  <span>
                    <ImagePlus size={12} />
                  </span>
                )}
              </button>
              <div className={styles.identity}>
                <InlineName
                  key={`${character.id}-${active}`}
                  name={active!}
                  editable={editable}
                  onRename={rename}
                />
                <div className={styles.identityMeta}>
                  <span className={styles.roleBadge}>
                    {profile.role || "Story role open"}
                  </span>
                  {profile.ageRange && <span>{profile.ageRange}</span>}
                  <span>
                    <Film size={13} />
                    {included.length}{" "}
                    {included.length === 1 ? "scene" : "scenes"}
                  </span>
                  <span>
                    <MessageSquare size={13} />
                    {character.dialogueCount} cues
                  </span>
                </div>
              </div>
              <div className={styles.profileActions}>
                <button
                  type="button"
                  className={styles.textButton}
                  onClick={() => setPrompts(true)}
                >
                  <Lightbulb size={15} />
                  <span>Writing prompts</span>
                </button>
                <IconButton
                  label="Toggle character summary"
                  active={inspector}
                  onClick={() => setInspector((v) => !v)}
                >
                  <PanelRight size={16} />
                </IconButton>
                <button
                  type="button"
                  className={styles.saved}
                  data-state={status}
                  disabled={status === "saved"}
                  onClick={() => void onSave()}
                >
                  {status === "saved" ? (
                    <Check size={13} />
                  ) : status === "saving" ? (
                    <LoaderCircle size={13} className={styles.spin} />
                  ) : null}
                  <span role="status">
                    {status === "saved"
                      ? "Saved"
                      : status === "saving"
                        ? "Saving…"
                        : status === "dirty"
                          ? "Unsaved changes"
                          : status === "conflict"
                            ? "Review changes"
                            : "Save failed · retry"}
                  </span>
                </button>
                <Menu
                  label="Character actions"
                  trigger={<Ellipsis size={18} />}
                  entries={[
                    ...(editable
                      ? [
                          {
                            kind: "item" as const,
                            label: "Duplicate character",
                            icon: <Copy size={14} />,
                            onSelect: () => duplicate(active!),
                          },
                          {
                            kind: "item" as const,
                            label: "Change reference image",
                            icon: <ImagePlus size={14} />,
                            onSelect: () => setReference(true),
                          },
                          menuSeparator,
                        ]
                      : []),
                    {
                      kind: "item",
                      label: "Shared project notes",
                      icon: <Users size={14} />,
                      onSelect: () => setShared(true),
                    },
                    ...(editable
                      ? [
                          menuSeparator,
                          {
                            kind: "item" as const,
                            label: "Delete character",
                            icon: <Trash2 size={14} />,
                            onSelect: () => setDeleting(active!),
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            </header>
            <div
              className={styles.tabs}
              role="tablist"
              aria-label="Character sections"
            >
              {TABS.map((t, index) => (
                <button
                  key={t.id}
                  id={`${tabId}-${t.id}`}
                  role="tab"
                  aria-selected={tab === t.id}
                  aria-controls={`${tabId}-panel`}
                  tabIndex={tab === t.id ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  onKeyDown={(e) => {
                    if (
                      !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                        e.key,
                      )
                    )
                      return;
                    e.preventDefault();
                    const next =
                      e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? TABS.length - 1
                          : (index +
                              (e.key === "ArrowRight" ? 1 : -1) +
                              TABS.length) %
                            TABS.length;
                    setTab(TABS[next].id);
                    document
                      .getElementById(`${tabId}-${TABS[next].id}`)
                      ?.focus();
                  }}
                >
                  <t.icon size={15} />
                  {t.label}
                  {t.id === "relationships" && links.length > 0 && (
                    <span>{links.length}</span>
                  )}
                  {t.id === "appearances" && included.length > 0 && (
                    <span>{included.length}</span>
                  )}
                </button>
              ))}
            </div>
            <div
              className={styles.profileContent}
              role="tabpanel"
              id={`${tabId}-panel`}
              aria-labelledby={`${tabId}-${tab}`}
              tabIndex={0}
            >
              {tab === "overview" && (
                <div className={`${styles.tabBody} ${styles.overviewBody}`}>
                  <div className={styles.overviewGrid}>
                    <div className={styles.overviewPrimary}>
                      <div className={styles.sectionHeading}>
                        <div>
                          <h2>Character details</h2>
                          <p>
                            Start with what makes {humanName(active!)} feel
                            real.
                          </p>
                        </div>
                      </div>
                      <div className={styles.descriptionEditor}>
                        <Field label="Character description">
                          <AutoGrowingTextarea
                            value={profile.description ?? ""}
                            maxLength={10000}
                            disabled={!editable}
                            placeholder="Who is this person? What do we notice first, and what takes longer to see?"
                            onChange={(event) =>
                              patch("description", event.target.value)
                            }
                          />
                        </Field>
                      </div>
                      <div className={styles.fieldGrid}>
                        <Field label="Age range">
                          <Input
                            value={profile.ageRange ?? ""}
                            maxLength={10000}
                            disabled={!editable}
                            placeholder="Early 30s"
                            onChange={(e) => patch("ageRange", e.target.value)}
                          />
                        </Field>
                        <Field label="Story role">
                          <Input
                            list={`${tabId}-roles`}
                            value={profile.role ?? ""}
                            maxLength={10000}
                            disabled={!editable}
                            placeholder="Protagonist, mentor, rival…"
                            onChange={(e) => patch("role", e.target.value)}
                          />
                        </Field>
                        <Field label="Gender / pronouns">
                          <Input
                            value={profile.pronouns ?? ""}
                            maxLength={10000}
                            disabled={!editable}
                            placeholder="Optional"
                            onChange={(e) => patch("pronouns", e.target.value)}
                          />
                        </Field>
                        <Field label="Occupation">
                          <Input
                            value={profile.occupation ?? ""}
                            maxLength={10000}
                            disabled={!editable}
                            placeholder="What occupies their days?"
                            onChange={(e) =>
                              patch("occupation", e.target.value)
                            }
                          />
                        </Field>
                      </div>
                    </div>
                    <details key={character.id} className={styles.storyGuide}>
                      <summary>
                        <BookOpen size={17} />
                        <div>
                          <strong>The story within</strong>
                          <span>Story prompts and first appearance</span>
                        </div>
                        <ChevronDown size={16} />
                      </summary>
                      <aside
                        className={styles.storySnapshot}
                        aria-label="Character story guide"
                      >
                        <div>
                          <span>WANTS</span>
                          <p>
                            {profile.want ||
                              profile.motivation ||
                              "What are they reaching for?"}
                          </p>
                        </div>
                        <div>
                          <span>NEEDS</span>
                          <p>
                            {profile.need ||
                              "What would actually change their life?"}
                          </p>
                        </div>
                        <div>
                          <span>THEIR JOURNEY</span>
                          <p>
                            {profile.arc ||
                              "Who could they become by the final scene?"}
                          </p>
                        </div>
                        <button
                          className={styles.textButton}
                          onClick={() => setTab("development")}
                        >
                          Explore their development
                          <ArrowRight size={14} />
                        </button>
                        <div className={styles.firstAppearance}>
                          <span>FIRST APPEARANCE</span>
                          {included[0] ? (
                            <button onClick={() => onWrite(included[0].id)}>
                              <span>
                                Scene {included[0].number}
                                <strong>{included[0].location}</strong>
                              </span>
                              <ArrowUpRight size={15} />
                            </button>
                          ) : (
                            <p>Their entrance is still to be written.</p>
                          )}
                        </div>
                      </aside>
                    </details>
                  </div>
                  <details className={styles.identityDetails}>
                    <summary>
                      <CircleUserRound size={18} />
                      <div>
                        <strong>The details that make them distinct</strong>
                        <span>
                          Appearance, voice, personality, and the little things.
                        </span>
                      </div>
                      <ChevronDown size={16} />
                    </summary>
                    <div className={styles.fieldGrid}>
                      {IDENTITY_FIELDS.map((f) =>
                        writingField(f.key, f.label, f.prompt),
                      )}
                    </div>
                  </details>
                  <div className={styles.overviewFooter}>
                    <span>
                      <Check size={13} />
                      Profiles stay connected to your screenplay.
                    </span>
                    <button
                      className={styles.textButton}
                      onClick={() => setTab("appearances")}
                    >
                      Explore scene appearances
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              )}
              {tab === "development" && (
                <div className={styles.tabBody}>
                  <div className={styles.sectionHeading}>
                    <div>
                      <p className={styles.eyebrow}>
                        THE PERSON BENEATH THE PLOT
                      </p>
                      <h2>Give their choices a reason.</h2>
                      <p>
                        Follow the questions that interest you. Every field is
                        optional.
                      </p>
                    </div>
                  </div>
                  <div
                    className={styles.arcTimeline}
                    aria-label="Character arc timeline"
                  >
                    {(
                      [
                        ["startingState", "At the start"],
                        ["internalConflict", "Under pressure"],
                        ["turningPoint", "The turning point"],
                        ["finalState", "By the end"],
                      ] as const
                    ).map(([key, label], i) => (
                      <div key={key} data-filled={!!profile[key]}>
                        <span>{String(i + 1).padStart(2, "0")}</span>
                        <strong>{label}</strong>
                        <p>
                          {profile[key] || "A part of their story to discover."}
                        </p>
                      </div>
                    ))}
                  </div>
                  {DEVELOPMENT_GROUPS.map((group, index) => (
                    <details
                      key={group.id}
                      className={styles.developmentSection}
                      open={
                        group.id === "motivation" ||
                        group.id === "arc" ||
                        undefined
                      }
                    >
                      <summary>
                        <span className={styles.sectionNumber}>
                          0{index + 1}
                        </span>
                        <div>
                          <h3>{group.title}</h3>
                          <p>{group.subtitle}</p>
                        </div>
                        <span className={styles.completion}>
                          {
                            group.fields.filter((f) => profile[f.key]?.trim())
                              .length
                          }
                          /{group.fields.length}
                        </span>
                        <ChevronDown size={17} />
                      </summary>
                      <div className={styles.fieldGrid}>
                        {group.fields.map((f) =>
                          writingField(f.key, f.label, f.prompt, 4),
                        )}
                      </div>
                    </details>
                  ))}
                </div>
              )}
              {tab === "relationships" && (
                <CharacterRelationships
                  doc={doc}
                  name={active!}
                  editable={editable}
                  onChange={onChange}
                  onSelect={(name) => {
                    select(name);
                    setTab("overview");
                  }}
                />
              )}
              {tab === "appearances" && (
                <div className={styles.tabBody}>
                  <div className={styles.sectionHeading}>
                    <div>
                      <p className={styles.eyebrow}>IN THE SCREENPLAY</p>
                      <h2>Follow them through the story.</h2>
                      <p>
                        Appearances come directly from the script. Review action
                        mentions to confirm their presence.
                      </p>
                    </div>
                    <span className={styles.tag}>
                      {appearances.filter((a) => a.needsReview).length} to
                      review
                    </span>
                  </div>
                  <div className={styles.appearanceStats}>
                    <div>
                      <span>SCENE APPEARANCES</span>
                      <strong>{included.length}</strong>
                    </div>
                    <div>
                      <span>FIRST SCENE</span>
                      <strong>{included[0]?.number ?? "—"}</strong>
                    </div>
                    <div>
                      <span>LAST SCENE</span>
                      <strong>{included.at(-1)?.number ?? "—"}</strong>
                    </div>
                    <div>
                      <span>DIALOGUE CUES</span>
                      <strong>{character.dialogueCount}</strong>
                    </div>
                  </div>
                  {appearances.length ? (
                    <div className={styles.appearanceList}>
                      {appearances.map((a) => (
                        <article
                          key={a.id}
                          data-excluded={a.participation === "absent"}
                        >
                          <button
                            className={styles.appearanceScene}
                            onClick={() => onWrite(a.id)}
                          >
                            <span className={styles.sceneNumber}>
                              {a.number}
                            </span>
                            <span>
                              <strong>{a.heading || "Untitled scene"}</strong>
                              <small>
                                <MapPin size={12} />
                                {a.location} <span>·</span>{" "}
                                {a.time || "Time not set"}
                              </small>
                            </span>
                            <ArrowUpRight size={16} />
                          </button>
                          <div className={styles.appearanceDetails}>
                            <span
                              className={styles.tag}
                              data-kind={a.participation}
                            >
                              {a.dialogueCount
                                ? "Speaking dialogue"
                                : a.participation === "present"
                                  ? "Physically present"
                                  : a.participation === "absent"
                                    ? "Excluded"
                                    : "Mentioned in action"}
                            </span>
                            <span>
                              {a.dialogueCount} cues
                              {a.voiceOnly ? " · off-screen / voice-over" : ""}
                            </span>
                            {a.needsReview && (
                              <span className={styles.reviewLabel}>
                                Presence needs review
                              </span>
                            )}
                          </div>
                          {a.excerpt && (
                            <blockquote>
                              {a.excerpt.length > 320
                                ? a.excerpt.slice(0, 320) + "…"
                                : a.excerpt}
                            </blockquote>
                          )}
                          {editable && (
                            <div className={styles.appearanceReview}>
                              <label>
                                Presence in this scene
                                <Select
                                  aria-label={`Presence in scene ${a.number}`}
                                  value={profile.appearances?.[a.id] ?? "auto"}
                                  onChange={(e) => {
                                    const next = { ...profile.appearances };
                                    if (e.target.value === "auto")
                                      delete next[a.id];
                                    else
                                      next[a.id] = e.target.value as
                                        | "present"
                                        | "mentioned"
                                        | "absent";
                                    onChange(
                                      updateCharacter(doc, active!, {
                                        appearances: next,
                                      }),
                                    );
                                  }}
                                >
                                  <option value="auto">
                                    Use screenplay detection
                                  </option>
                                  <option value="present">
                                    Physically present
                                  </option>
                                  <option value="mentioned">
                                    Mention only
                                  </option>
                                  {!a.dialogueCount && (
                                    <option value="absent">
                                      Exclude this mention
                                    </option>
                                  )}
                                </Select>
                              </label>
                              <span>
                                {a.dialogueCount
                                  ? "Dialogue remains connected to this scene."
                                  : "Your review changes the profile’s count."}
                              </span>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.emptyPanel}>
                      <Film size={30} strokeWidth={1.3} />
                      <h3>Their entrance is still ahead.</h3>
                      <p>
                        Write a character cue or mention {active} in an action
                        paragraph. Their scenes will appear here automatically.
                      </p>
                      <Button onClick={() => onWrite(doc.blocks[0]?.id ?? "")}>
                        Go to screenplay
                        <ArrowRight size={14} />
                      </Button>
                    </div>
                  )}
                </div>
              )}
              {tab === "notes" && (
                <CharacterNotebookView id={character.id} notebook={notebook} />
              )}
            </div>
          </>
        ) : (
          <div className={styles.studioEmpty}>
            <div>
              <Users size={38} strokeWidth={1.1} />
              <p className={styles.eyebrow}>EVERY STORY STARTS WITH SOMEONE</p>
              <h1>Who will we meet?</h1>
              <p>
                Add a name. Discover the rest as you write.
                <br />
                Characters in your screenplay appear here automatically.
              </p>
              {editable && (
                <Button variant="primary" onClick={() => setAdding(true)}>
                  <Plus size={16} />
                  Add your first character
                </Button>
              )}
            </div>
          </div>
        )}
      </main>
      {inspector && !narrow && inspectorContent}
      <Dialog
        open={narrow && navDrawer}
        title="Your characters"
        onClose={() => setNavDrawer(false)}
      >
        {navigator}
      </Dialog>
      <Dialog
        open={narrow && inspector}
        title="Character summary"
        onClose={() => setInspector(false)}
      >
        {inspectorContent}
      </Dialog>
      <Dialog
        open={adding}
        title="Meet someone new"
        onClose={() => setAdding(false)}
        actions={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={
                !normalizeCue(newName) ||
                directory.some((c) => c.name === normalizeCue(newName)) ||
                directory.length >= 500
              }
              onClick={create}
            >
              Create character
              <ArrowRight size={14} />
            </Button>
          </>
        }
      >
        <p className={styles.dialogIntro}>
          A name is enough to begin. You can discover everything else along the
          way.
        </p>
        <Field
          label="Character name"
          error={
            newName && directory.some((c) => c.name === normalizeCue(newName))
              ? "This character already exists."
              : undefined
          }
        >
          <Input
            autoFocus
            value={newName}
            maxLength={60}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Mara"
            onKeyDown={(e) => {
              if (e.key === "Enter") create();
            }}
          />
        </Field>
        <Field label="Story role" hint="Optional">
          <Select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
            <option value="">Discover their role later</option>
            {STORY_ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
      </Dialog>
      <Dialog
        open={!!deleting}
        title={`Delete ${deleting ? humanName(deleting) : "character"}?`}
        onClose={() => setDeleting(null)}
        actions={
          <>
            <Button onClick={() => setDeleting(null)}>Keep character</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleting && editable)
                  onChange(removeStudioCharacter(doc, deleting));
                setDeleting(null);
              }}
            >
              Delete profile
            </Button>
          </>
        }
      >
        <p>
          This removes the character profile and its relationships from this
          draft. Their screenplay dialogue and scene text are preserved. You can
          restore the profile from the character navigator.
        </p>
      </Dialog>
      <Dialog
        open={shared && !!active}
        title={`Shared project notes · ${active ? humanName(active) : ""}`}
        onClose={() => setShared(false)}
      >
        <p className={styles.dialogIntro}>
          These notes are shared with the project team across scripts.
        </p>
        {active && (
          <SharedCharacterNote
            key={active}
            projectId={projectId}
            name={profile.sharedNoteKey ?? active}
            editable={editable}
            standalone
          />
        )}
      </Dialog>
      <Dialog
        open={reference && !!active}
        title="A visual reference"
        onClose={() => {
          if (!referenceBusy) setReference(false);
        }}
        actions={
          <>
            <Button
              disabled={referenceBusy}
              onClick={() => setReference(false)}
            >
              Close
            </Button>
            {profile.referenceId && (
              <Button
                disabled={referenceBusy}
                onClick={() => {
                  if (active)
                    onChange(
                      updateCharacter(doc, active, { referenceId: undefined }),
                    );
                  setReference(false);
                }}
              >
                Remove reference
              </Button>
            )}
            <Button
              loading={referenceBusy}
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus size={15} />
              Choose image
            </Button>
          </>
        }
      >
        <p className={styles.dialogIntro}>
          A face, a sketch, or a little inspiration. References stay out of
          screenplay exports.
        </p>
        <input
          type="file"
          hidden
          ref={fileRef}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void uploadReference(e.target.files?.[0])}
        />
        <p className={styles.muted}>JPG, PNG, or WebP · up to 5 MB</p>
        {referenceError && (
          <p role="alert" className={styles.errorMessage}>
            {referenceError}
          </p>
        )}
      </Dialog>
      <Dialog
        open={prompts}
        title="A little room to explore"
        onClose={() => setPrompts(false)}
      >
        <p className={styles.dialogIntro}>
          Writing prompts grounded in this character’s current profile. Choose a
          direction, then make it your own.
        </p>
        {active && (
          <div className={styles.promptList}>
            {[
              {
                label: "Discover their past",
                tab: "development" as Tab,
                text: profile.background
                  ? `Which part of ${humanName(active)}’s past would they tell differently from someone who was there?`
                  : `What happened before the first scene that ${humanName(active)} still carries?`,
              },
              {
                label: "Find the contradiction",
                tab: "development" as Tab,
                text: profile.want
                  ? `What would ${humanName(active)} refuse to do, even to get ${profile.want.slice(0, 120)}?`
                  : "What do they say they value, and what do their choices reveal?",
              },
              {
                label: "Explore a connection",
                tab: "relationships" as Tab,
                text: links[0]
                  ? `What is left unsaid between ${humanName(active)} and ${humanName(links[0].from === active ? links[0].to : links[0].from)}?`
                  : "Who could make this character change their mind?",
              },
              {
                label: "Read between the scenes",
                tab: "appearances" as Tab,
                text: `Across ${included.length} scenes, where do their choices reveal a change?`,
              },
            ].map((p) => (
              <button
                key={p.label}
                onClick={() => {
                  setTab(p.tab);
                  setPrompts(false);
                }}
              >
                <span>
                  <strong>{p.label}</strong>
                  <span>{p.text}</span>
                </span>
                <ArrowUpRight size={17} />
              </button>
            ))}
          </div>
        )}
        <p className={styles.footnote}>
          These are writing prompts, not AI-generated changes. Nothing is
          applied to your profile.
        </p>
      </Dialog>
      <datalist id={`${tabId}-roles`}>
        {STORY_ROLES.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </section>
  );
}
