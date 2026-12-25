# G+1 House: interactive tour

A website for the house. Visitors open one link. Nothing to install or download.

- **House view:** point at a floor (tap on a phone) to light it up, then click to open it.
- **Floor views:** each floor from above with numbered rooms. "Choose a floor" lists them.
- **360° view:** click a number, then drag to look around. Scroll or pinch to zoom.
- **Time slider:** moves the light from morning to night.
- **Explore:** picture cards of the main rooms, and "Walk inside" to move freely in 3D.
- **Book a visit:** opens WhatsApp or email with the visit request ready to send.

## Turn on the website

In this repository open **Settings > Pages**, choose **Deploy from a branch**, then **main** and **/ (root)**, and save. After a minute or two the site is at https://kumarsumitdtu-hash.github.io/house-tour/

Anyone with the link can see the house and its layout.

## Set your details

Open `config.js` and fill in the WhatsApp number or email, the name and the short line under it. Everyone who opens the site can see these. If both contacts are empty, WhatsApp opens and asks the visitor to choose who to send the message to.

## Try it on your computer

Browsers block parts of the site when `index.html` is opened directly. In this folder run `python -m http.server 8000` and open `http://localhost:8000`.

## Credits

3D code: [three.js](https://threejs.org) (MIT). Textures, plants and skies: [Poly Haven](https://polyhaven.com) (CC0). Pictures made in Blender. Font: Schibsted Grotesk (OFL), from Google Fonts.
