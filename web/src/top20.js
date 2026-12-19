import forecast from "../top20/forecast.json";
import { standings } from "../top20/standings.js";
import { art } from "./pick-assets.js";
import { locale, t } from "./i18n.js";
import { escape } from "./ui.js";

const signatures = import.meta.glob("./assets/top20/*.png", { eager: true, query: "?url", import: "default" });

export function render(root) {
  root.innerHTML = standings(forecast, {
    locale, translate: t, escape, logo: art,
    signature: name => signatures[`./assets/top20/${name}.png`],
  });
}
