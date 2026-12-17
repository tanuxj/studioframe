# Product photography

These WebP assets are real StudioFrame screens captured at 1440 x 1000, device scale factor 2. All records belong to an isolated fictional demonstration account and production. Storyboard art consists of editable vector sketches saved through the actual drawing API.

To refresh: start a stable production build on port 3000 and a headless Chrome instance on debugging port 9361. Prepare an isolated ui-review-\*@studioframe.test account with a screenplay, a breakdown, storyboard, shot list, schedule and crew. Set STUDIOFRAME_DEMO_SESSION to an absolute path outside the repository containing the demo session. Then run `node scripts/marketing/capture.mjs` from frontend.

The JSON session supplies cookies, email, projects[0].id, script.id, board (storyboard ID), and shotList (shot-list ID). Never commit session files or credentials. The capture script rejects non-review email addresses. Check every image before publishing, then delete the isolated account and workspace.

Do not run a build while capturing from the same .next directory. The capture uses the sharp dependency bundled with Next.js, with no added package.

## Brand

The original SVG mark uses two interlocking film strips to suggest S and a frame. Source: public/brand/studioframe-mark.svg. The shared BrandMark component and app icon use the same geometry. Palette: forest #405d43 and warm white #fafaf7. Created directly as vector code; no raster generation or external logo asset.

## Public URL

A deployment domain has not been supplied. Configure metadataBase and canonical URLs for the verified production hostname before publishing; do not index localhost. No billing plans or prices are advertised because billing is not connected.

Validation: production build and ESLint passed. Browser checks covered 375, 390, 768, 1024, 1280, 1440, and 1920 pixels; all five workflow tabs, image loads, mobile navigation, and pricing. Run check.mjs with Chrome debugging on port 9361 to repeat the public-page smoke checks.
