# Film Production Management Platform --- Complete Product & Engineering Build Prompt

## 1. Product vision

Build a complete, production-ready film production management platform
inspired by the capabilities and approachable user experience of
StudioBinder.

The product should support the real end-to-end workflow of a film
production company, a marketing agency, a branded-content studio or a
creator team: from an initial idea and script through breakdown,
storyboarding, shot planning, scheduling, call sheets, on-set
production and post-production.

This is not a static dashboard, UI prototype or collection of
disconnected CRUD pages. Build a cohesive application in which all
modules share the same projects, scenes, people, locations, assets,
schedules and production data.

The product should be suitable for: - Independent filmmakers. -
Directors and assistant directors. - Screenwriters. - Producers and
production managers. - Cinematographers and camera teams. - Art,
costume, makeup, sound and other departments. - Production companies
managing multiple projects. - Marketing and advertising agencies. -
Branded-content and commercial producers. - Influencers, creators and
creator-management teams. - Social, performance and content studios
producing short-form video.

Support feature films, short films, documentaries, episodic series,
advertisements, commercials, music videos, branded content, corporate
and explainer video, YouTube and long-form digital, influencer
campaigns, and short-form social content (TikTok, Reels, Shorts,
Stories and similar).

### Product philosophy

**Powerful functionality underneath; simple workflows on the surface.**

Use StudioBinder as the primary reference for simplicity, clarity,
navigation and production-oriented workflows. Do not copy its branding
or exact interface. Create an original product with similarly
approachable usability.

The application should feel like professional production software:
simple, clean and pleasant to use for long stretches, in the same
spirit as StudioBinder. It must not feel like a generic SaaS admin
panel.

------------------------------------------------------------------------

## 2. Mandatory technology choices

Use the following core technology stack:

-   **Frontend and application server:** Next.js with App Router and
    TypeScript.
-   **Database:** PostgreSQL.
-   **File and media storage:** Cloudflare R2.

Next.js should power the frontend and the application's server-side
functionality. Use Next.js Server Components, Server Actions and Route
Handlers where appropriate. Do not introduce a separate Express backend
by default.

PostgreSQL is the system of record for relational application data.

Cloudflare R2 is the object storage layer for uploaded files and media.

### Stack constraints

-   Do not add Redis as a required infrastructure dependency.
-   Do not add MongoDB, Firebase, Supabase or another database.
-   Do not use AWS S3 as the storage provider.
-   Do not introduce a separate Express API service.
-   Do not use Prisma.
-   Do not create unnecessary microservices.
-   Do not add infrastructure simply because it is fashionable.

Use well-maintained libraries where a feature genuinely requires them.
Keep dependencies limited and document why significant libraries are
used.

Use a consistent PostgreSQL data-access layer. Prefer Sequelize for
ORM/database access; do not use Prisma. Keep database queries and
persistence logic out of UI components.

For Cloudflare R2, use its S3-compatible API with server-side
credentials. Never expose R2 secret credentials to the browser.

------------------------------------------------------------------------

## 3. Product-wide UI and UX direction

### Primary design reference: StudioBinder

The UI must feel as simple, clean and pleasant as StudioBinder: calm
white workspace, light chrome, clear labels, generous spacing, and
only one obvious thing to do next.

StudioBinder is the primary look, density and navigation reference.
The product should feel like a quiet production office, not a design
tool, an NLE, a CRM or an analytics suite. Do not copy StudioBinder
branding, magenta wordmark or exact layout. Recreate the same ease:
open a project, see where you are, start working.

A first-time user should understand the screen without a tutorial.
If a screen needs a legend or onboarding modal to be usable, the
layout is too busy. Simplify it.

### What "pleasant like StudioBinder" means

-   Airy, not empty. Plenty of white space around the page, table or
    canvas. Content sits on a light surface and is easy to read.
-   Quiet chrome. Nav, toolbars and side rails are slim. They never
    compete with the script, board or sheet.
-   One primary action per screen. Secondary actions live in a
    modest overflow or appear on hover/selection.
-   Soft, professional color. Near-white canvas, light grey
    page-surround, dark readable text, one restrained accent for
    selection, links and the main button.
-   Friendly, not cute. Tone is warm and capable. Empty states are
    short and useful. No mascots, no confetti, no dashboard
    illustrations filling the page.
-   Fast to scan. Titles, tabs and lists are obvious. The eye
    lands on the work, then on the next action.
-   Progressive. Advanced production controls stay tucked away
    until the current task needs them.

The finished UI should make people want to stay and write or plan,
the way a well-set StudioBinder script page does.

### Core design principles

1.  Simplicity above decoration.
2.  Clear hierarchy above visual complexity.
3.  Functionality above unnecessary animation.
4.  Familiar patterns and predictable navigation.
5.  Keep common actions easy to find.
6.  Reveal advanced controls progressively instead of showing everything
    at once.
7.  Use consistent interaction patterns across modules.
8.  Avoid unnecessary steps in common workflows.
9.  Preserve generous but efficient spacing.
10. Do not sacrifice simplicity as features are added.
11. Pleasant to look at for long writing and planning sessions.
12. Prefer one calm layout over many nested cards and panels.

### Visual direction

Use a restrained, professional light interface:

-   Near-white application background (`#FAFAFA`–`#F4F5F7` range).
-   White work surfaces for pages, tables and editors.
-   Dark, readable body text (near-black, never pure harsh black
    on a cold blue-grey).
-   Muted secondary text for metadata and hints.
-   Hairline grey borders (`1px`, low contrast). Dividers instead
    of boxes wherever possible.
-   Minimal or no drop shadows. If a surface must lift (popover,
    dialog), use a very soft shadow.
-   Small, consistent corner radii (about 4–8px). Not pill-shaped
    cards.
-   Comfortable spacing: 8px base grid, generous padding in page
    headers and empty states, tighter in data tables.
-   One accent color used sparingly (selection underline, primary
    button, active nav). Default accent should be a calm
    production teal or ink-blue, not a loud gradient.
-   Clear labels and the dedicated film-production icon set.
-   UI type: a clean, highly readable sans (for example Inter or
    a similar humanist/neo-grotesk) at a modest scale. Page titles
    around 18–20px, body 14px, meta 12–13px. Do not use oversized
    marketing headings inside the app.
-   Screenplay body stays Courier Prime 12pt. AV and short-form
    editors use the UI sans in a light table/beat layout.

Avoid: - Purple or blue gradients. - Glassmorphism. - Neon or
saturated palettes. - Dark mode as the default (a later optional
theme is fine; the primary product is light). - Excessive rounded
cards. - Card-in-card nesting. - Too many bordered containers. -
Oversized dashboard statistics. - Decorative illustrations that
add no value. - Excessive colors. - Large headings on every
screen. - Too many buttons competing for attention. - Unnecessary
animation and visual effects. - Dense interfaces that overwhelm
nontechnical users. - Generic SaaS, finance or analytics icon
packs. - Sticky walls of chips, badges and status pills. - Full-
width colored sidebars that dominate the screen. A compact dark
or light rail is acceptable if it stays narrow and labeled.

### Layout principles

Use a consistent application shell inspired by StudioBinder's
calm structure:

-   A compact left rail for project stages (Write, Breakdown,
    Visualize, Plan, Shoot, Settings), each with a short label
    and a thematic icon.
-   A light top bar with project name, script/document tabs when
    relevant, and a few quiet actions (share, sync, more).
-   A clear page title and one primary action on the right.
-   A focused main workspace (script page, table, board or
    canvas) with lots of surrounding light.
-   Optional right rail for comments and tasks, collapsed unless
    the user opens it.
-   Optional left list (revisions, scenes, frames) only when the
    current tool needs it, and never wider than necessary.

Do not force every module into the same inner layout. A screenplay
editor, storyboard canvas, stripboard and call sheet have different
interaction requirements. They must share the same shell, type,
color, icons and spacing while using purpose-built workspaces.

Default information density is comfortable, like StudioBinder, not
compact like a trading terminal. Offer a compact density later if
needed; ship comfortable first.

Navigation grouping: expose a small set of stages, then the tools
inside the stage. Example: Write contains Screenplay, AV Scripts,
Short-form, Docs. Visualize contains Storyboards, Shot Lists,
Moodboards, Floor Plans. Do not dump every module into one long
sidebar.

### Interaction and motion

-   Clicks feel immediate. No waiting spinners for local UI.
-   Hover states are subtle (background tint, underline).
-   Selected tabs use a simple accent underline or quiet fill.
-   Motion is optional and short (150–200ms, ease-out) for
    panels and toasts only.
-   No page-load animations, parallax or bouncing icons.
-   Toasts are small, bottom or top, one line, auto-dismiss.
-   Dialogs are modest in size, white, with a clear title,
    short copy and one primary button.

### Empty, loading and error states

Empty states: one thematic icon, one sentence, one action ("New
scene", "Create storyboard"). No long marketing copy.

Loading: skeleton of the actual layout or a small inline spinner.
Never a full-screen branded loader after first paint.

Errors: plain language next to the field or a calm banner. Never
a stack dump or a blocking modal for a failed autosave.

### Iconography

Icons are part of the product identity. They must feel like production
software, not a generic CRUD dashboard.

Use one shared icon system across the application. Prefer a custom or
carefully curated SVG set drawn for this product. If a maintained
stroke-icon library is used as a base, extend it with film-specific
glyphs rather than using the stock set unchanged.

Visual rules: - Simple, clean line icons with a consistent stroke
weight. - Optical alignment and the same viewBox, padding and corner
treatment. - Monochrome by default, using the current text or muted
foreground color. - Active, selected or accent states use the product
accent color only. - Small, readable sizes in navigation and tables;
slightly larger in empty states. - No filled cartoon glyphs, 3D icons,
emoji, gradient icons or decorative illustrations as navigation
icons.

Theme the metaphors to filmmaking and production work: - Screenplay:
formatted script page, scene heading or typewriter-adjacent mark. -
AV scripts: two-column video/audio page. - Short-form: vertical
phone-frame beat list. -
Breakdown: tagged scene strip or highlighted script excerpt. -
Storyboards: framed sketch panel or storyboard grid. - Shot lists:
camera with a numbered slate. - Moodboards: pinboard of stills. -
Floor plans: overhead blocking diagram. - Stripboard: colored
production strips. - Schedule: shooting-day calendar. - Call sheets:
printed call sheet / clipboard. - Cast and crew: talent slate or
department badge. - Locations: location pin over a set plan. -
Documents and media: film can, stills sleeve or production folder. -
Budget: production ledger. - On-set: clapperboard. - Post-production:
timeline or edit bin. - Voice-to-sketch: microphone over a sketch
frame.

Do not use interchangeable generic icons such as a house for Home, a
gear for every settings surface, a generic sparkle for AI, a generic
document for every file type, or the same people silhouette for every
cast, crew and contacts view. Settings may use a restrained gear only
when the label already says Settings. AI actions use a production
metaphor (sketch frame, slate or microphone), never a rainbow sparkle.

Pairing with text: - Navigation items always show a label with the
icon. - Primary actions always show a text label; an icon may sit
beside the label. - Icon-only controls are allowed only for compact
toolbars (canvas tools, playback, zoom) and must have an accessible
name and tooltip. - Empty states may use a single thematic icon plus
a short explanation.

Implementation: - Store icons as SVG components or an SVG sprite in
the shared UI layer. - Name icons by production meaning, not by
shape (`icon-storyboard-frame`, not `icon-grid`). - Keep one size
scale (for example 16 / 20 / 24). - Do not mix two icon libraries on
the same screen. - Dark-on-light contrast must meet accessibility
requirements.

### Usability requirements

-   Use clear text labels; do not rely only on icons for important
    actions.
-   Add tooltips for less obvious controls.
-   Prefer inline editing where practical.
-   Use confirmation dialogs only for destructive or consequential
    actions.
-   Provide useful empty, loading, error and success states.
-   Show clear save and upload status.
-   Make keyboard navigation and accessibility a priority.
-   Ensure forms have clear validation and helpful error messages.
-   Keep mobile layouts usable, especially for call sheets, tasks,
    contacts and on-set information.
-   Optimize creative editing workspaces for desktop and tablet.
-   Avoid horizontal overflow on standard mobile screens.

------------------------------------------------------------------------

## 4. Application information architecture

### Global navigation

Provide a simple global navigation: - Home - Projects - My Tasks -
Calendar - Contacts - Media Library - Notifications - Organization
Settings

Only show navigation items the current user is allowed to access.

### Project navigation

When a user opens a project, provide project-specific navigation as a
compact stage rail, in the StudioBinder manner, not a long dump of
every tool:

1.  Overview
2.  Write — Development, Screenplay, AV Scripts, Short-form, Docs
3.  Breakdown
4.  Visualize — Storyboards, Shot Lists, Moodboards, Floor Plans
5.  Plan — Stripboard, Shooting Schedule, Cast & Crew, Locations,
    Tasks, Budget
6.  Shoot — Call Sheets, On-set Production
7.  Post — Post-production
8.  Settings — Project Settings

Keep the rail labeled and uncluttered. Only one stage is expanded at
a time. Tools inside a stage appear as simple text tabs or a short
sub-list.

Group related items logically if the navigation becomes too long. Do not
overwhelm the user with every possible action at once.

Under Scripts, use sub-navigation for Screenplay, AV Scripts and
Short-form. Default the open tab from project type. For a
short-form or influencer project, do not lead with stripboard and
floor plans; keep those available but secondary.

------------------------------------------------------------------------

## 5. Main product modules and functional requirements

Every module must be implemented as a real workflow with persistent
data, validation, permissions, loading states, error handling and tests.
Do not create nonfunctional mock controls.

### 5.1 Authentication, organizations and teams

Implement: - Sign up, sign in and sign out. - Secure session
management. - Password reset and email verification flows. - User
profile and account settings. - Organization creation. - Organization
invitations. - Organization membership. - Multiple organizations per
user. - Role-based access control. - Project-level permissions. -
Department-level access where relevant.

Suggested roles: - Organization Owner - Administrator - Producer -
Production Manager - Director - Screenwriter - Assistant Director -
Department Head - Agency Producer / Account Lead - Copywriter /
Creative - Content Creator / Talent - Social Producer - Crew Member -
Read-only Collaborator / Client Viewer

Enforce authorization on the server for every protected operation.
Hiding a button in the UI is not authorization.

### 5.2 Projects

Users must be able to: - Create, edit, archive and delete projects
subject to permissions. - Choose project type. - Add title, logline,
synopsis, genre, format, production company, client or brand, platform
and project dates. - Upload a project poster or cover image. - Set
project status. - Add collaborators and departments. - Configure
project settings. - View project activity and recent changes.

Project types must include at least: Feature film. Short film.
Documentary. Episodic series. Commercial / advertisement. Music
video. Branded content. Corporate / explainer. YouTube / long-form
digital. Influencer campaign. Short-form social. Event / live
capture. Other.

The chosen type should set a sensible default writing workspace:
narrative types open the screenplay editor; commercials, corporate
and branded jobs open AV scripts; influencer and short-form social
jobs open the short-form script editor. Users can still add any
script format to any project.

Support project templates where useful, including templates for a
30-second commercial, a 15-second social ad, a creator talking-head,
a UGC product demo and a multi-platform campaign with several
short-form cuts.

### 5.3 Project overview

Create a concise production overview showing: - Project title and
status. - Project details. - Upcoming production dates. - Tasks
requiring attention. - Recent activity. - Recent documents. - Team and
department updates. - Progress indicators where meaningful.

Do not turn this into a wall of statistics or cards. Prioritize useful
information.

### 5.4 Development and project documents

Support development materials such as: - Logline. - Synopsis. -
Treatment. - Pitch document. - Director's notes. - Research. -
References. - Project attachments.

Allow users to organize and version documents.

### 5.5 Screenplay editor

Build a professional screenplay editor that looks and behaves like
production screenwriting software (Final Draft, WriterDuet, Fade In,
StudioBinder Write): the writer types, and the page formats itself.

The writing surface must read as a script page, not as a generic
document or notes app. Use a centered white page on a quiet
background. Keep chrome compact so the Courier page is the focus.

#### Screenplay typography

Industry screenplays are written in a 12-point monospaced Courier so
that one page is roughly one minute of screen time. That timing is
how producers, ADs and schedulers estimate runtime. Changing the
font, size or margins breaks that contract.

Default typeface: **Courier Prime** at **12pt** (10-pitch, ~55 lines
per page). Courier Prime is the current production default in many
apps because it is more readable on screens than Courier New and has
a usable bold. License and self-host it from `public/fonts/`. Do not
load it from a third-party CDN.

Acceptable fallbacks, in order: Courier Prime, Courier Final Draft
equivalent metrics, Courier, then Courier New. Never use a
proportional UI font (Inter, Roboto, system sans, Georgia, Times)
inside the script body, PDF preview or printed script.

Rules: - Body text is 12pt only. Do not offer a size picker that
changes page timing. - Line height matches Courier 12 on US Letter
(~55 lines excluding the page number). - Ragged right. Never
full-justify. - Scene headings may be bold (Courier Prime bold);
do not use color, italics or underline as the default scene style. -
The rest of the application (navigation, comments, tasks, buttons)
keeps the product UI type. Only the script page, revision compare
and script PDF use Courier Prime.

#### Page geometry

Match US Letter production margins so on-screen pages and exported
PDFs agree:

-   Paper: US Letter 8.5 × 11 in. Offer A4 as a project option
    without changing Courier 12pt or element logic.
-   Top / bottom: 1 in.
-   Left: 1.5 in (binding / brads).
-   Right: 1 in (0.5–1.25 in is the traditional tolerance; keep 1 in
    as default).
-   Page numbers: top right, 0.5 in from the top, from page 2.
    Title page and page 1 are unnumbered.
-   About 55 lines per page, excluding the page number.

Element indents from the left edge of the page (standard production
layout):

-   Scene heading / slugline: 1.5 in, full measure, ALL CAPS.
    Pattern: `INT./EXT. LOCATION - DAY/NIGHT`.
-   Action: 1.5 in left, ~6 in measure, present tense.
-   Character cue: 3.7 in left, ALL CAPS. Extensions such as
    `(V.O.)`, `(O.S.)`, `(CONT'D)` sit beside the name.
-   Parenthetical: 3.1 in left, short, lowercase.
-   Dialogue: 2.5 in left, ~3.5 in wide.
-   Transition: ~6 in left / right-aligned, ALL CAPS (`CUT TO:`).
-   Shot / subheader: action margin, ALL CAPS, used sparingly.
-   Dual dialogue: two character/dialogue columns on one line when
    the writer requests it.

Shooting-script scene numbers sit on both sides of the slugline
(left ~0.75 in, right ~1 in from the page edge), as in locked
production drafts. Spec drafts may hide numbers until the script is
locked or the user turns numbering on.

Do not let writers drag margins, shrink type or switch to a display
font to "shorten" a script. Page count must stay honest.

#### Writing scenes

As the user types, apply screenplay elements automatically. The
writer should not set fonts or indents by hand.

-   Enter / Tab cycle through elements the way production apps do
    (scene heading → action → character → dialogue →
    parenthetical, with Shift+Tab reversing).
-   Typing `INT.` or `EXT.` at the start of a line promotes it to a
    scene heading and uppercases it.
-   Character names autocomplete from the project character list.
    A new cue can create a character record after confirmation.
-   First appearance of a character in action is uppercased.
    Sounds, key props and important production elements may be
    uppercased in action.
-   Action stays present tense; do not auto-rewrite prose, but
    keep the layout as action.
-   Keep scene headings on one line when possible.
-   Show a live scene navigator from parsed sluglines.
-   Show page number and approximate runtime (about 1 page = 1
    minute) without turning the editor into a dashboard.
-   Comments and tasks sit in a narrow right rail so they do not
    cover the page. Selecting a scene heading, action or dialogue
    can attach a comment or a task to that range.

Support screenplay elements: - Scene headings / sluglines. - Action. -
Character names. - Dialogue. - Parentheticals. - Transitions. - Shot
descriptions where appropriate. - Dual dialogue. - Lyrics / montage /
intercut blocks. - Title page.

Required functionality: - Industry-standard screenplay formatting as
specified above. - Automatic formatting and keyboard shortcuts. -
Scene numbering for shooting scripts. - Page and approximate runtime
indicators. - Scene navigator. - Character detection and character
list. - Search and replace. - Undo and redo. - Autosave with visible
save status. - Manual save where appropriate. - Version history. -
Revision tracking with colored revision marks when a locked script
changes. - Script locking or controlled editing where required. -
Comments and notes on lines and scenes. - Assign tasks to teammates
from a scene or a selected script range (see Tasks). - Import and
export through Fountain, FDX and PDF at minimum. - Print-friendly
screenplay PDF that uses the same Courier Prime metrics as the
editor. - Scene-level metadata. - Episode support for series
projects.

Use a focused document-first interface. The screenplay page should be
readable and resemble a properly formatted screenplay. Avoid surrounding
the writing area with excessive panels.

Do not silently overwrite a user's work. Handle concurrent edits and
conflicts safely.

A project may contain a narrative screenplay, AV scripts and
short-form scripts together. Courier Prime 12pt and production
screenplay margins apply only to the screenplay editor, its
compare view and its PDF. AV and short-form editors use the
product UI type in a production table or beat layout.

### 5.5.1 AV scripts (two-column)

Build a two-column audio/visual script editor for commercials,
branded content, corporate video, music videos, YouTube and agency
work. This is the format marketing teams, clients and VO artists
actually use. It is not a screenplay with different labels.

Layout: - Rows are timed beats or setups. - Columns include Video /
visual, Audio / VO / dialogue / SFX / music, optional Duration,
optional Reference image, optional Notes or super/on-screen text. -
Users can show, hide and reorder extra columns without breaking
existing rows. - Segments and banners group rows (open, product,
proof, CTA). - Rows reorder by drag and drop. - Running duration
and word count update live, including per segment.

Required fields and behavior: - Visual description, shot size,
camera move, graphics, product framing and talent action. - Audio
as VO, dialogue, SFX or music, clearly labeled. - On-screen text /
supers / lower thirds. - Target length (for example 6s, 15s, 30s,
60s, 90s). - Client, brand, campaign and deliverable notes. -
Reference stills from the media library. - Comments, client review
and task assignment on a row or segment. - Version history. -
Export PDF (full, VO-only, video-only) and CSV. - Optional talent
view that shows only the audio column.

Do not force Courier, sluglines or character-cue indents on AV
scripts. Keep the table readable for clients who are not
screenwriters.

### 5.5.2 Short-form and creator scripts

Build a short-form script workspace for influencers, creator teams
and social agencies. One project can hold many scripts (hooks,
variants, platform cuts, A/B lines).

Each short-form script should capture: - Platform (TikTok, Instagram
Reels, YouTube Shorts, Stories, paid social, other). - Aspect ratio
(default 9:16; also 1:1 and 16:9). - Target duration. - Hook (first
1–3 seconds). - Spoken script or talking-head lines. - Beat-by-beat
visuals and B-roll. - On-screen text and captions. - CTA. - Music /
trending audio notes. - Talent / creator on camera. - Product,
offer, brand mentions and legal / disclosure notes (paid
partnership, #ad). - Thumbnail or cover still. - Caption, hashtags
and posting notes as metadata, not mixed into the spoken script
unless the user wants that.

Writing surface: a vertical beat list that feels like planning a
15–60 second video, not a feature screenplay. Each beat has timing,
visual, audio/spoken line, on-screen text and notes. Show a simple
duration bar so the hook, body and CTA stay inside the target
length.

Required functionality: - Create, duplicate and version scripts. -
Duplicate a script to another platform and keep the spoken line
while changing duration and visual beats. - Templates: talking-head
hook, UGC demo, before/after, listicle, skit, voiceover-over-B-roll,
product unboxing, testimonial, ad variation. - Assign tasks from a
beat (film B-roll, pull product, schedule post). - Link beats to
shots, storyboard frames and media. - Comments for the creator,
editor and brand. - Export a creator-facing one-pager and a
production PDF. - Optional voice-to-sketch on a beat when AI is
configured.

Keep this workspace fast. A creator or agency producer should draft
a 30-second script in a few minutes without film-production
chrome they do not need. Hide stripboard-heavy tools for
short-form project types unless the user opens them.

### 5.6 Script breakdown

Allow a production team to break down a screenplay scene by scene, an
AV script row by row, or a short-form beat by beat.

Recognize and manage: - Cast. - Background actors / extras. - Props. -
Set dressing. - Locations. - Costumes. - Hair and makeup. - Vehicles. -
Animals. - Stunts. - Special effects. - Visual effects. - Sound. -
Camera. - Lighting. - Production notes. - Other custom elements.

Required functionality: - Parse screenplay scenes into breakdown
records. - Allow manual correction of parsed scenes and elements. -
Assign colors or categories consistently. - Add notes and department
ownership. - Link breakdown items to scenes, people, locations and
documents. - Filter by scene, department, category and status. -
Generate breakdown reports. - Track changes when a screenplay revision
affects a breakdown. - Preserve manual edits when reprocessing a script
wherever possible.

AI-based parsing may be added as an assistive feature, but users must be
able to review and correct results.

### 5.7 Storyboard and sketch studio

Build a practical storyboard workspace for directors and
cinematographers.

Users must be able to: - Create sequences. - Add, duplicate, reorder and
delete frames. - Draw directly on a canvas. - Use pencil, brush, eraser,
line, rectangle, ellipse, arrow and text tools. - Upload reference
images. - Add annotations and camera movement arrows. - Add shot
descriptions. - Add frame numbers. - Set aspect ratio. - Zoom and pan. -
Undo and redo. - Save and reopen work. - Export storyboards to PDF and
image formats. - Link frames to screenplay scenes and shot-list entries.

Use a large central canvas with a compact toolbar and simple frame
navigation. Keep advanced controls contextual.

Sketching must be genuinely interactive and persistent, not a static
image placeholder.

#### Voice-to-sketch scene frames

Writers and directors must be able to describe a scene by voice and
receive a sketch-style image they can attach to that scene.

This is an assistive storyboard tool, not an automatic film renderer.
The generated image should look like a production sketch or rough
storyboard panel: pencil, graphite, ink or simple blocking lines.
It must not default to photoreal cinematic stills.

Entry points: - Storyboard canvas: "Describe this frame" voice
control on a selected frame or empty frame. - Screenplay scene
navigator and scene detail: generate or replace a scene sketch from
a spoken description. - Shot list row: generate a sketch reference
for a shot and link it to the matching storyboard frame.

Required flow: 1. User chooses a scene, sequence or frame. 2. User
holds or taps a microphone control and speaks the shot or scene
description, or pastes/types the same description. 3. The product
transcribes the audio and shows the transcript for review. 4. The
user may edit the transcript before generating. 5. The product
builds a generation prompt from the transcript plus available scene
context: slugline, action lines, characters, location, time of day,
shot size, camera movement and any locked visual notes. 6. A
background job generates a sketch-style image. 7. The image appears
as a reviewable candidate on the frame. 8. The user accepts,
regenerates, discards or opens it on the drawing canvas for manual
correction.

Required functionality: - Push-to-talk and typed-description
fallback. - Visible recording state, duration and cancellation. -
Transcript review and edit before generation. - Sketch style
presets: pencil storyboard, ink panel, rough blocking, value
thumbnail. - Optional use of existing character, location or
moodboard references when the user attaches them. - Regeneration
with a refined voice or text note ("make it a close-up", "add rain",
"move camera left"). - Accepting a result creates or updates a
storyboard frame linked to the scene and, when relevant, a shot. -
Accepted images are stored in Cloudflare R2 and remain editable on
the canvas. - Rejected candidates can be discarded without changing
the scene. - Generation status, retries and failures are visible. -
Works without a microphone by using typed description only.

Do not auto-replace an existing hand-drawn frame. Do not generate
video, photoreal stills or finished concept art unless the user
later chooses a separate, explicitly labeled action. Keep this
module optional: if no speech or image provider is configured, hide
generation and keep drawing, upload and annotation fully usable.

### 5.8 Shot lists

Create shot lists connected to scenes and storyboards.

Suggested fields: - Shot number. - Scene. - Shot description. - Shot
size / type. - Camera angle. - Camera movement. - Lens. - Camera body or
setup. - Framing. - Estimated duration. - Equipment. - Lighting notes. -
Audio notes. - Storyboard reference. - Priority. - Status. - Department
notes.

Required functionality: - Create, edit, duplicate and reorder shots. -
Filter and sort. - Group by scene, sequence or shooting day. - Switch
between table and visual views. - Link shots to storyboard frames. -
Generate a sketch reference from a spoken or typed shot description
when AI is configured. - Export shot lists. - Track completion status.

Keep the default interface as a clean, readable table.

### 5.9 Moodboards and lookbooks

Provide a visual workspace for: - Reference images. - Color palettes. -
Text notes. - Visual themes. - Locations. - Costume references. -
Production design references. - Lighting references. - Camera
references.

Support image upload, placement, resizing, ordering, annotations and
grouping. Allow moodboards to be shared with selected project members.

### 5.10 Floor plans and camera blocking

Build a simple diagram editor for planning scenes.

Support: - Room or location layouts. - Walls, doors and windows. -
Furniture and props. - Character positions. - Camera positions and
directions. - Lighting positions. - Movement paths. - Labels and
annotations. - Grid, zoom and pan. - Undo and redo. - Save and export.

Allow users to link floor plans to scenes and shot lists.

The interface should be approachable to users who are not professional
CAD designers.

### 5.11 Stripboard

Build a production stripboard for scheduling scenes.

Each strip should represent a scene and show relevant information: -
Scene number. - Scene heading. - Day/night. - Interior/exterior. -
Location. - Cast. - Estimated duration. - Page count. - Special
requirements.

Required functionality: - Drag and drop scene strips. - Create shooting
days. - Reorder scenes. - Group by location or shooting day. - Add meal
breaks and company moves. - Add schedule notes. - Calculate estimated
day duration. - Display cast requirements. - Save schedule versions. -
Prevent invalid or unauthorized changes. - Export stripboards.

Keep the stripboard visually clear and easy to operate.

### 5.12 Shooting schedule and calendar

Support: - Shooting days. - Prep days. - Rehearsals. - Tech scouts. -
Production meetings. - Company moves. - Holidays and unavailable
dates. - Department events.

Provide calendar and schedule views. Link schedule entries to stripboard
scenes, locations and cast.

Show scheduling conflicts and availability warnings. Do not silently
change the schedule to resolve conflicts.

### 5.13 Call sheets

Generate call sheets from the shooting schedule.

Support: - Production title and date. - Shooting day number. - General
crew call. - Individual cast calls. - Scene schedule. - Locations and
addresses. - Parking and transport details. - Weather information when
an appropriate provider is configured. - Sunrise and sunset when
available. - Meal and break information. - Safety and emergency
contacts. - Production notes. - Department notes. - Attachments and
special instructions.

Required functionality: - Editable call sheet. - Live printable
preview. - PDF export. - Version history. - Distribution to selected
crew members. - Delivery status where supported. - Acknowledgement or
confirmation workflow. - Access control for sensitive contact
information.

Call sheets must be readable on mobile devices.

### 5.14 Cast and crew

Build a project directory with: - Name. - Contact information. -
Department. - Role. - Emergency contact where permission allows. -
Availability. - Notes. - Attached documents. - Assigned scenes. -
Assigned shooting days.

Support: - Cast and crew categories. - Department grouping. - Search and
filters. - Invitations. - Project assignments. - Availability
management. - Contact export subject to permissions.

Protect personal information through role-based access.

### 5.15 Locations

Support: - Location name. - Address. - Location type. - Contact
person. - Photos. - Access instructions. - Parking. - Permits. -
Restrictions. - Scout notes. - Linked scenes. - Linked shooting days. -
Documents.

Allow users to connect locations to scenes and schedules. Provide map
integration only when configured; the core application must remain
usable without a map provider.

### 5.16 Tasks and production workflow

Provide task management for projects and departments so a director or
screenwriter can turn a note on the page into work for the team.

Directors, screenwriters, producers, production managers, assistant
directors and department heads must be able to assign tasks to
project members. Crew members can complete, comment on and
reassign tasks they are allowed to touch. Read-only collaborators
cannot create or assign tasks.

Support: - Task title and description. - Assignee (one person or
several). - Watchers. - Department. - Due date. - Priority. -
Status. - Attachments. - Comments. - Dependencies where
appropriate. - Activity history. - Link to a scene, slugline,
script range, breakdown item, shot, storyboard frame, location,
document or shooting day.

Assignment from the script: - From the screenplay editor, a
director or screenwriter can select a scene or a span of action /
dialogue and choose Assign task. - From an AV script, an agency
producer, copywriter or director can assign a task on a row or
segment. - From a short-form script, a creator, social producer or
director can assign a task on a hook, beat or CTA. - The new task
inherits the project and a short excerpt (slugline, AV row, or
beat). - The assignee picker shows project members, filtered by
department. - The assigned person is notified in-app (and by email
when configured). - The script's right rail has Comments and Tasks
tabs on the current scene, row or beat. - Opening a task from My
Tasks or the project board jumps back to the linked script location
when one exists.

Required functionality: - Create, assign, reassign and complete
tasks. - Filter by assignee, department, scene, due date and
status. - My Tasks across projects. - List and board views. -
Mention teammates in comments. - Permission checks on the server
for every assign and edit.

Keep the task experience straightforward. Do not bury assignment
behind a separate admin tool; it belongs in the writer's and
director's normal workspace.

### 5.17 Documents and media library

Create a centralized project media library.

Support: - Images. - PDFs. - Video files. - Audio files. - Production
documents. - Reference material. - Other allowed file types.

Required functionality: - Upload and download. - Folder organization. -
Search and filters. - File previews where supported. - Metadata. -
Tags. - Project and module associations. - Access permissions. - File
replacement and version tracking where appropriate. - Safe deletion and
recovery strategy.

Store file binaries in Cloudflare R2. Store metadata, ownership,
permissions, associations and object keys in PostgreSQL.

Never expose private R2 credentials or unrestricted bucket access to the
browser.

### 5.18 Budget and expenses

Support: - Budget categories. - Planned amounts. - Actual expenses. -
Vendors. - Expense dates. - Notes. - Receipts and attachments. -
Department-level views. - Budget-versus-actual summaries.

Use clear financial tables and simple summaries. Do not claim to provide
accounting or tax compliance unless specifically implemented.

### 5.19 On-set production workspace

Provide a mobile-friendly production view for active shooting days.

Support: - Today's schedule. - Scene progress. - Shot completion. -
Delays. - Production notes. - Incidents and issue logs. - Updated call
sheet. - Crew information. - Location information. - Relevant documents.

Make important information easy to access quickly on a phone.

### 5.20 Post-production

Provide tracking for: - Editing. - VFX. - Sound. - Music. - Color
grading. - Subtitles. - Deliverables. - Review and approval.

Support: - Task status. - Assigned department or person. - File
attachments. - Review comments. - Timecode-based feedback where
supported. - Version history. - Approval status.

Do not attempt to build a full nonlinear video editor in the initial
product. Focus on production tracking and review workflows.

### 5.21 AI assistance --- optional, modular

AI should assist users rather than control their production workflow.

Keep AI integrations modular and optional. The core product must work
without a speech, language or image provider configured. When a
provider is missing, hide generation actions and keep every non-AI
workflow fully usable.

AI output must be reviewable and editable. Never silently modify a
screenplay, schedule, breakdown, call sheet or storyboard based on AI
output.

#### Voice-to-sketch for writers and directors

This is the primary AI capability for creative planning.

A writer or director should be able to speak a scene or shot
description and receive a sketchy storyboard image for that scene.

Example: the director opens Scene 12, holds the microphone and says
"Night exterior alley, wet pavement, two figures under a single
streetlamp, wide shot, camera slowly pushing in, rain in the
backlight." The product transcribes the line, shows it for edit, then
generates a pencil-style storyboard panel. The director accepts it
onto the scene, redraws on the canvas, or speaks a refinement.

Design intent: - Capture intent at speaking speed. - Produce a
planning sketch, not a finished picture. - Stay attached to a real
scene, shot or storyboard frame. - Leave the human in control of
accepting, editing and discarding.

Speech capture: - Browser microphone with explicit permission. -
Push-to-talk and tap-to-toggle recording. - Clear recording,
processing and error states. - Store the audio take in Cloudflare R2
when the user keeps the generation, subject to project permissions. -
Transcribe with a pluggable speech-to-text provider. - Always show
the transcript and allow correction. - Typed description is a
first-class equal path, not a degraded afterthought. - Support
common production language: shot size, lens feel, camera move,
blocking, time of day, weather, mood.

Image generation: - Constrain the default look to storyboard
sketching: graphite, pencil, ink line, rough value thumbnail or
simple blocking. - Include a style instruction so results stay
sketchy even if the underlying model can produce photoreal images. -
Use scene context from the screenplay and breakdown when present:
slugline, INT/EXT, day/night, characters, location, props and
existing visual notes. - Allow optional reference stills from the
scene, moodboard or uploaded sketch. - Generate one candidate by
default; allow additional takes. - Do not invent cast likenesses of
real people unless the user supplies an approved reference and
explicitly asks to match it.

Review and persistence: - Show the transcript, prompt summary, style
and resulting sketch together. - Accept writes a storyboard frame
image and links it to the scene and optional shot. - Reject leaves
the scene unchanged. - Refine starts from the current transcript and
sketch. - Accepted assets live in R2; metadata, prompt, transcript
and links live in PostgreSQL. - Record the source as voice, text or
mixed so teams can audit how a frame was created.

Safety and product rules: - Treat this as an assist, never as
auto-storyboard-the-whole-script. - Do not batch-generate an entire
screenplay into images unless a user explicitly runs a later, gated
action with progress and per-frame review. - Rate-limit generation
endpoints. - Do not send other projects' media, secrets or full
screenplays to a provider when only a scene excerpt is required. -
Show when a provider is unavailable. - Keep drawing tools working if
generation fails.

#### Other optional AI capabilities

Additional assistive capabilities, each independently optional: -
Screenplay summaries. - Character and scene analysis. - Suggested
breakdown elements. - Shot suggestions from a scene. - Production
document search. - Schedule conflict explanations. - Call sheet
drafting.

Each of these must present a review step before any production record
is created or changed.

------------------------------------------------------------------------

## 6. Production-level software architecture

Build the application with clear separation of concerns. Avoid placing
the entire product's business logic in React components or a handful of
oversized route files.

Use a modular monolith architecture initially. It is easier to develop,
test and deploy than premature microservices, while still allowing
modules to be separated later if scale genuinely requires it.

### Recommended project structure

Use a structure similar to:

``` text
film-production-platform/
├── public/
│   ├── icons/          # product SVG icon set
│   ├── images/
│   └── fonts/          # Courier Prime for the screenplay page
│
├── src/
│   ├── app/
│   │   ├── (marketing)/
│   │   ├── (auth)/
│   │   ├── (app)/
│   │   │   ├── home/
│   │   │   ├── projects/
│   │   │   ├── tasks/
│   │   │   ├── calendar/
│   │   │   ├── contacts/
│   │   │   ├── media/
│   │   │   └── settings/
│   │   ├── api/
│   │   ├── layout.tsx
│   │   ├── error.tsx
│   │   ├── not-found.tsx
│   │   └── globals.css
│   │
│   ├── components/
│   │   ├── ui/
│   │   ├── icons/      # themed production icons
│   │   ├── layout/
│   │   ├── navigation/
│   │   ├── forms/
│   │   ├── tables/
│   │   ├── dialogs/
│   │   └── feedback/
│   │
│   ├── modules/
│   │   ├── auth/
│   │   ├── organizations/
│   │   ├── projects/
│   │   ├── screenplay/
│   │   ├── av-scripts/
│   │   ├── short-form-scripts/
│   │   ├── breakdown/
│   │   ├── storyboards/
│   │   ├── shot-lists/
│   │   ├── moodboards/
│   │   ├── floor-plans/
│   │   ├── stripboard/
│   │   ├── scheduling/
│   │   ├── call-sheets/
│   │   ├── cast-crew/
│   │   ├── locations/
│   │   ├── tasks/
│   │   ├── documents/
│   │   ├── media/
│   │   ├── budgets/
│   │   ├── production/
│   │   ├── post-production/
│   │   └── ai-assist/
│   │
│   ├── server/
│   │   ├── database/
│   │   │   ├── connection.ts
│   │   │   ├── models/
│   │   │   ├── migrations/
│   │   │   └── seeders/
│   │   ├── auth/
│   │   ├── permissions/
│   │   ├── storage/
│   │   │   └── r2/
│   │   ├── ai/
│   │   │   ├── speech.ts
│   │   │   └── sketch-image.ts
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── validators/
│   │   ├── jobs/
│   │   ├── events/
│   │   └── observability/
│   │
│   ├── lib/
│   │   ├── utils/
│   │   ├── constants/
│   │   ├── formatters/
│   │   └── shared/
│   │
│   ├── hooks/
│   ├── types/
│   └── config/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
│
├── docs/
│   ├── architecture.md
│   ├── database-schema.md
│   ├── permissions.md
│   ├── storage.md
│   ├── api-conventions.md
│   └── development-roadmap.md
│
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

This is a recommended logical structure, not a requirement to create
empty folders. Create files as real functionality is implemented. Keep
module boundaries clear.

### Module boundaries

Each major module should own its: - UI components. - Types. - Validation
schemas. - Business rules. - Service functions. - Repository/data
access. - Tests.

Modules may use other modules through clearly defined service
interfaces. Avoid circular dependencies.

### Frontend architecture

-   Use Next.js App Router.
-   Use TypeScript throughout.
-   Prefer Server Components for data-driven pages that do not need
    browser interaction.
-   Use Client Components only for interactive interfaces such as
    editors, canvases, drag-and-drop and local stateful controls.
-   Keep business logic out of presentation components.
-   Reuse shared UI components.
-   Use the shared production icon set for navigation, empty states
    and module actions.
-   Build accessible forms and controls.
-   Use a consistent design token system. Keep product UI type
    separate from screenplay type: Courier Prime 12pt only on the
    script page, revision compare and script PDF.
-   Handle loading, error, empty and success states.
-   Avoid giant page components. Split complex screens into maintainable
    components.
-   Keep state local when possible. Use shared state only when multiple
    components genuinely need it.
-   Avoid duplicating server data in multiple client stores.

### Backend and application-server architecture

Use Next.js server-side functionality as the backend layer.

Organize server code into: - Route Handlers for HTTP endpoints and
integrations. - Server Actions for appropriate application mutations. -
Services for business logic. - Repositories for database operations. -
Validators for input validation. - Authorization policies for access
control. - Storage adapters for Cloudflare R2. - Optional adapters
for speech-to-text and sketch image generation. - Domain events and
job abstractions for operations that should not block a request.

Speech and image providers must sit behind a narrow interface so they
can be swapped or disabled without changing storyboard UI. Do not
call a provider from a React component. Generation must run as a
server-side job with authentication, permission checks, rate limits
and stored transcripts.

Do not place database queries, authorization rules or business logic
directly in page components.

Every server operation must: 1. Authenticate the user. 2. Validate the
input. 3. Check organization and project membership. 4. Check the
required permission. 5. Execute business logic. 6. Persist changes
transactionally where needed. 7. Return a consistent response. 8. Log
unexpected failures without exposing secrets.

### API conventions

-   Use predictable resource-oriented routes.
-   Validate all external input.
-   Return consistent success and error structures.
-   Use correct HTTP status codes.
-   Apply pagination to potentially large collections.
-   Support filtering and sorting deliberately.
-   Avoid exposing internal database errors.
-   Document important endpoints.
-   Enforce authorization at the server boundary.
-   Never trust organization IDs, project IDs or user IDs supplied by
    the browser without checking access.

### Database architecture

Use PostgreSQL as the primary relational database.

Design a normalized schema with clear foreign keys, indexes, unique
constraints and appropriate deletion behavior.

At minimum, plan entities for: - Users. - Sessions. - Organizations. -
Organization memberships. - Invitations. - Roles and permissions. -
Projects. - Project memberships. - Departments. - Project activity. -
Screenplays. - Screenplay versions. - Scenes. - Characters. - AV
scripts. - AV script rows and segments. - Short-form scripts. -
Short-form beats. - Platforms and duration targets. - Breakdown
items. - Storyboards. - Storyboard sequences. - Storyboard frames. -
Drawing data or stored drawing assets. - Voice-to-sketch takes. -
Speech transcripts. - Generated sketch candidates. - Shot lists. -
Shots. -
Moodboards. - Moodboard items. - Floor plans. - Floor plan elements. -
Stripboards. - Shooting days. - Schedule entries. - Call sheets. - Call
sheet recipients. - Cast and crew. - Locations. - Tasks. - Task
assignees. - Task links to scenes and script ranges. - Comments. -
Documents. - Media assets. - File versions. - Budget categories. -
Expenses. - Post-production tasks. - Notifications. - Audit events.

Use UUIDs or another consistent identifier strategy. Define timestamps
consistently, including created_at and updated_at where appropriate.

Use database transactions for multi-step operations such as moving
scenes between shooting days or publishing a call sheet.

Add indexes for common lookups, filters and foreign-key relationships.
Avoid loading entire project histories or media libraries without
pagination.

Create and maintain database migrations. Do not rely on manually
changing production database schemas.

### Multi-tenancy and authorization

Treat organization and project boundaries as fundamental security
boundaries.

-   Every organization-owned record must be associated with an
    organization.
-   Project data must be scoped to the correct organization and project.
-   Validate access in server-side services and repositories.
-   Prevent insecure direct object references.
-   Restrict sensitive cast and crew contact data.
-   Restrict financial information to authorized roles.
-   Keep an audit trail for important actions.
-   Test that users cannot access another organization's records by
    changing IDs in requests.

### Cloudflare R2 storage architecture

Use Cloudflare R2 for all uploaded binary assets.

Implement a storage service abstraction with operations such as: -
Create upload authorization. - Complete or confirm upload. - Retrieve a
temporary download URL. - Delete an object. - Replace an object. - Check
object metadata where supported.

Recommended upload flow: 1. Browser requests an upload authorization
from the application server. 2. Server authenticates the user and checks
project permissions. 3. Server validates file type, size and
destination. 4. Server creates a short-lived signed upload URL or
controlled upload authorization. 5. Browser uploads directly to R2. 6.
Browser confirms completion with the application server. 7. Server
verifies and records the asset metadata in PostgreSQL.

Store in PostgreSQL: - File ID. - Organization ID. - Project ID where
applicable. - Original filename. - Object key. - MIME type. - File
size. - Uploaded by. - Related module/entity. - Visibility and
permissions. - Created and updated timestamps. - Version information
where applicable.

Voice-to-sketch assets follow the same storage rules. Store audio
takes, generated sketch images and any derived thumbnails in R2.
Store transcript text, prompt summary, style preset, provider name,
job status and links to scene, shot and storyboard frame in
PostgreSQL. Do not keep raw provider secrets in those records.

Security requirements: - Never expose R2 secret keys in client-side
code. - Use short-lived signed URLs. - Validate file types and sizes
server-side. - Generate safe object keys; do not trust user-supplied
paths. - Enforce project permissions before upload and download. - Do
not make private project files publicly accessible by default. - Handle
failed, abandoned and incomplete uploads. - Provide a cleanup strategy
for orphaned objects. - Avoid storing binary file contents in
PostgreSQL.

### Background work

Do not introduce Redis or a separate queue platform as a mandatory
dependency.

Create a small job abstraction for work such as PDF generation, large
exports, media processing, speech transcription, sketch generation
and notifications. Start with a PostgreSQL-backed job table or
another simple reliable approach compatible with the chosen
infrastructure.

Jobs must support: - Pending, running, completed and failed states. -
Retry policy. - Error details safe for internal diagnostics. -
Idempotency where needed. - Execution status visible to the user when
relevant.

Do not pretend a background task is asynchronous if it is running in a
request and may time out.

### Real-time collaboration

Design collaboration so it can be introduced without rewriting the
application.

Prioritize safe autosave and conflict handling first. For simultaneous
screenplay editing or live canvas collaboration, use an appropriate
collaboration protocol/library and a compatible persistence strategy.

Requirements: - Never silently overwrite another user's changes. - Show
who is editing where appropriate. - Handle reconnects. - Persist
revisions. - Recover from interrupted sessions. - Keep permissions
enforced for collaboration sessions.

Do not add Redis solely to claim real-time support. Document any
additional infrastructure only if a chosen collaboration implementation
truly requires it.

------------------------------------------------------------------------

## 7. Data relationships and workflow integration

The product must behave as one connected production system.

Examples: - A screenplay contains scenes. - An AV script contains
timed video/audio rows. - A short-form script contains hook, beats
and a CTA for a platform and duration. - A scene can have breakdown
items. - A scene can have storyboard frames. - A scene can have a
voice-to-sketch take, transcript and generated sketch candidates. -
A storyboard frame can originate from a hand drawing, an upload or
an accepted sketch generation. - A scene can have shots. -
A scene can be assigned to a shooting day. - A shooting day has schedule
entries and a call sheet. - A scene references cast, locations and
production requirements. - A call sheet is generated from schedule and
project information. - A task can be linked to a scene, script range,
department, location or document, and assigned to a project
member by a director, screenwriter or other authorized role. - A media asset can be linked to multiple relevant
project entities through explicit associations. - A post-production task
can reference an asset or deliverable.

Avoid duplicated independent copies of the same data. Use shared
relational records and clear associations.

When source data changes, identify dependent data that may need review.
For example, when a shooting schedule changes after a call sheet is
prepared, flag the call sheet as potentially outdated rather than
silently rewriting a distributed document.

------------------------------------------------------------------------

## 8. Reliability, security and quality requirements

### Security

-   Secure authentication and session handling.
-   Server-side authorization on every protected operation.
-   Input validation and output encoding.
-   CSRF protection where applicable.
-   Rate limiting for sensitive endpoints.
-   Secure cookie settings.
-   Safe file upload validation.
-   No secrets in client bundles.
-   No sensitive information in logs.
-   Safe error messages.
-   Audit important administrative and production actions.

### Reliability

-   Use database transactions for related mutations.
-   Handle duplicate submissions safely.
-   Design idempotent operations where appropriate.
-   Provide recovery for failed uploads and exports.
-   Avoid silent data loss.
-   Use safe deletion and retention rules.
-   Handle concurrent updates deliberately.

### Performance

-   Paginate large datasets.
-   Add appropriate database indexes.
-   Avoid N+1 database queries.
-   Load heavy editors only when needed.
-   Lazy-load large media previews.
-   Optimize image thumbnails and previews.
-   Avoid unnecessary client-side JavaScript.
-   Keep project navigation responsive.
-   Do not load every project module's data on the project overview
    page.

### Accessibility

-   Keyboard-accessible navigation and controls.
-   Visible focus states.
-   Semantic HTML.
-   Accessible labels.
-   Sufficient contrast.
-   Dialog focus management.
-   Screen-reader-friendly form errors.

### Testing

Implement: - Unit tests for business rules and utility functions. -
Integration tests for services and database operations. - Authorization
tests for organization and project boundaries. - API tests for important
Route Handlers. - End-to-end tests for critical workflows.

Critical end-to-end workflows include: 1. Create an organization. 2.
Invite a team member. 3. Create a project. 4. Add a screenplay. 5.
Create and edit scenes in industry screenplay format. 5b. Create an
AV commercial script and a short-form social script. 6. Assign a
task on a scene to a teammate. 7. Break down a scene. 8. Create
storyboard frames. 9. Dictate a scene description and accept a
sketch-style image onto that scene. 10. Create a shot list. 11.
Schedule a scene. 12. Generate a call sheet. 13. Upload and retrieve
a project asset. 14. Verify a user without permission cannot access
protected data.

------------------------------------------------------------------------

## 9. Development process and implementation phases

Do not attempt to build every module in one unstructured pass.

Work incrementally. Each phase must produce working, tested
functionality.

### Phase 0 --- Repository and architecture inspection

Before changing code: - Inspect the existing repository. - Identify the
current framework, dependencies and conventions. - Identify existing
working functionality. - Preserve useful code. - Identify architectural
problems. - Propose the implementation plan. - Do not overwrite working
functionality without a reason.

Create: - `README.md` - `docs/architecture.md` -
`docs/database-schema.md` - `docs/permissions.md` - `docs/storage.md` -
`docs/development-roadmap.md` - `DEVELOPMENT_STATUS.md`

### Phase 1 --- Foundation

Implement: - Next.js application structure. - TypeScript
configuration. - Design tokens and shared UI that match the
StudioBinder-like light, airy, low-chrome look. - Themed production
icon set and icon components. - Global and project navigation as a
compact labeled stage rail (Write, Breakdown, Visualize, Plan,
Shoot). - Authentication. - Organizations and memberships. -
Roles and permissions. - PostgreSQL connection and migrations. -
Cloudflare R2 storage adapter. - Project creation and management.

### Phase 2 --- Project workspace and screenplay

Implement: - Project overview. - Project navigation. - Development
documents. - Screenplay editor with Courier Prime 12pt, production
margins and automatic scene / action / character / dialogue
formatting. - AV two-column script editor for commercials and
branded video. - Short-form / creator script editor with hook,
beats, on-screen text, CTA, platform and duration. - Scene
management. - Character management. - Autosave. - Revision history. -
Comments and scene-linked task assignment from the script. -
Import/export foundations.

### Phase 3 --- Script breakdown

Implement: - Scene breakdown. - Production element categories. -
Department assignments. - Notes and reports. - Links between scenes and
breakdown records. - Script revision impact handling.

### Phase 4 --- Creative planning

Implement: - Storyboard sequences and frames. - Drawing canvas. -
Sketch tools. - Undo/redo. - Image references. - Voice and text
scene description capture. - Sketch-style image generation for
scenes and frames, with transcript review and accept/reject. -
Moodboards. - Floor plans and camera blocking.

Voice-to-sketch may ship behind a provider configuration flag, but
the capture UI, transcript review, job status and storage model
should be in place with this phase. If no provider is configured,
show a clear unavailable state and keep manual sketching working.

### Phase 5 --- Shot planning

Implement: - Shot lists. - Shot metadata. - Scene and storyboard
connections. - Table and visual views. - Voice or text sketch
generation from a shot description. - Export.

### Phase 6 --- Scheduling

Implement: - Stripboard. - Shooting days. - Drag-and-drop scheduling. -
Schedule calendar. - Cast availability. - Conflict warnings. - Schedule
versions.

### Phase 7 --- Production management

Implement: - Cast and crew. - Departments. - Locations. - Full task
board, My Tasks and assignment notifications (scene-linked
assignment from the script should already exist in Phase 2). -
Documents. - Media library. - Permissions and sharing.

### Phase 8 --- Call sheets and on-set tools

Implement: - Call sheet editor. - Schedule-based generation. - PDF
export. - Distribution and acknowledgements. - Mobile-friendly on-set
workspace.

### Phase 9 --- Budget and post-production

Implement: - Budget and expenses. - Post-production task tracking. -
Reviews and approvals. - Timecode feedback where supported. -
Deliverables.

### Phase 10 --- Advanced capabilities and hardening

Implement as justified: - Real-time collaboration. - Additional AI
assistance beyond voice-to-sketch (summaries, breakdown suggestions,
call sheet drafting). - Voice-to-sketch refinements: reference
images, style presets, batch review. - Advanced reporting. -
Notifications. - Subscription and billing integration if required. -
Performance optimization. - Security review. - Backup and recovery
procedures. - Production deployment documentation.

------------------------------------------------------------------------

## 10. Engineering rules for the coding agent

Follow these rules throughout implementation:

1.  Build real functionality, not static mockups.
2.  Do not use hardcoded sample data as a substitute for database
    integration.
3.  Seed demo data only through explicit development seeders.
4.  Every visible action must work or be clearly marked as not yet
    available.
5.  Do not leave dead buttons or fake interactions.
6.  Persist user changes in PostgreSQL.
7.  Store binary assets in Cloudflare R2.
8.  Enforce authorization on the server.
9.  Validate all inputs.
10. Use database migrations.
11. Keep business logic out of UI components.
12. Keep modules maintainable and clearly separated.
13. Reuse shared UI patterns without forcing identical layouts on
    different tools. Use the themed production icon set; do not
    drop in generic dashboard icons.
14. Do not introduce additional infrastructure without explaining the
    need.
15. Do not replace the required stack with another stack.
16. Do not use Prisma.
17. Do not introduce Redis as a required dependency.
18. Do not claim a feature is complete until it works and has been
    tested.
19. Update `DEVELOPMENT_STATUS.md` after each meaningful implementation
    phase.
20. Document important architectural decisions.

### Definition of done for every module

A module is complete only when: - Its main workflows work. - Data
persists correctly. - Loading, empty, error and success states exist. -
Permissions are enforced. - Validation is implemented. - Important edge
cases are handled. - The UI follows the shared design system and
themed icon set. - Tests cover important behavior. - Documentation is
updated.

### Final product quality bar

The finished application should: - Feel as simple, clean, pleasant
and approachable as StudioBinder. - Keep chrome quiet so the script,
board or call sheet is the star of the screen. - Support professional film production workflows. - Have a
coherent, production-level frontend and backend architecture. - Keep all
production data connected. - Be secure for multiple organizations and
teams. - Use Next.js, PostgreSQL and Cloudflare R2 as the core stack. -
Be maintainable and extensible. - Work reliably rather than merely
looking complete.

Build this as a serious production product. Prioritize a small number of
fully working, polished workflows over a large number of superficial
modules.
