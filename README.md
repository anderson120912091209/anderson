# anderson chen — personal site

An ultra-minimal personal site. No framework, no build step — just HTML files and one stylesheet. Edit in any text editor, refresh the browser.

## Files

- `index.html` — about page (look for `<!-- EDIT -->` comments)
- `writing.html` — list of posts
- `posts/` — one HTML file per post
- `posts/_template.html` — copy this to start a new post
- `style.css` — all styling; tweak the CSS variables at the top to retune colors/width

## Writing a new post

1. Copy `posts/_template.html` to `posts/my-post-title.html`
2. Fill in the title, date, and paragraphs
3. Add one line to the list in `writing.html` (newest on top):

```html
<li>
  <a href="posts/my-post-title.html">my post title</a>
  <span class="leader"></span>
  <time datetime="2026-08-01">aug 2026</time>
</li>
```

## Preview locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173

## Deploy (free options)

- **GitHub Pages**: push this repo to GitHub, then Settings → Pages → deploy from `main` branch root.
- **Netlify / Vercel**: drag-and-drop the folder, or connect the repo. No build command, output directory is the root.

The site auto-supports dark mode (follows the visitor's system setting).
