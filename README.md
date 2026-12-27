# My Virtual Closet

A **100% free, private, static Progressive Web App (PWA)** for organizing your wardrobe, building outfits, planning what to wear, and getting outfit suggestions using only the clothes you own.

- **No paid database, hosting, or subscriptions**
- **No backend server or API key required**
- **Works offline once installed on your phone, tablet, or computer**
- **Stores all photos and outfits locally in your browser using IndexedDB**
- **Includes full JSON Backup & Restore**

---

## How to Host Free on GitHub Pages (No Coding Needed)

1. **Create a free GitHub account** at [github.com](https://github.com) if you don't already have one.
2. **Create a new repository** named `my-virtual-closet` (keep it **Public** so GitHub Pages is completely free).
3. **Upload this project's files** to that repository (either using the **GitHub button** in AI Studio, or by unzipping the downloaded folder and choosing **Add file → Upload files** on GitHub).
   - Make sure the hidden folder `.github/workflows/deploy-pages.yml` is included.
4. In your GitHub repository, open **Settings → Pages**.
5. Under **Build and deployment → Source**, choose **GitHub Actions**.
6. Wait 1–2 minutes for the green checkmark under the **Actions** tab. Your app will be live at:
   `https://<your-github-username>.github.io/my-virtual-closet/`

No code edits are needed—the app uses relative paths (`./`) so it works automatically under any repository name!

---

## Install on Your Phone or Computer

- **Android / Chrome / Edge**: Open your site and tap **Install App** in the menu (or Storage & Backup).
- **iPhone / iPad (Safari)**: Open your site, tap **Share** (`□↑`), then choose **Add to Home Screen**.

---

## What Changed for Free Static Hosting

Paid cloud AI features require a server and billing-enabled API key, so they were replaced with free, offline-friendly browser alternatives:

- **Clothing Photo Auto-Tagging**: Instead of cloud AI vision, uploading photos runs a free browser analyzer that detects the **dominant garment color** directly from the image pixels and suggests **category, material, pattern, style, and seasons** from the filename. You can edit every field instantly.
- **Smart Outfit Stylist**: Instead of a cloud LLM, the stylist uses a built-in **rule-based fashion engine** running 100% locally in your browser. It reads your request (occasion, season, style, requested number of outfits, attached outfit, or specific item like *"Style my black boots"*), checks your Personal Style Profile (favorite colors, styles, dislikes), considers optional free weather from Open-Meteo, and builds color-coordinated outfits strictly from items you own.
- **Live Weather Lookup (Optional)**: Connects directly to the free, no-key **Open-Meteo** API when online.

---

## Browser Storage Notes

Because everything stays free and private in your browser (IndexedDB):
- Your wardrobe is stored **on this device/browser only**.
- Clearing browser site data or using Private/Incognito mode will delete it.
- Open **Storage & Backup → Download Backup (.json)** regularly to keep a safe copy or move your closet between your phone and computer.
