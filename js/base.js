// Where the site lives. Works at the root of a domain (aihistudios.com/) and in a sub-folder
// (meet1833.github.io/aihi-website/): every file path in the scripts goes through url().
export const BASE = new URL('../', import.meta.url).href;
export const url = (path) => BASE + path.replace(/^\//, '');
