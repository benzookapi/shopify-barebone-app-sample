import {register} from "@shopify/web-pixels-extension";
import {buildGa4Payload, getPixelEndpoint, sendPixelEvent} from "./ga4.js";

register(({analytics, settings, init}) => {
  const endpoint = getPixelEndpoint(init.data.shop, settings);
  if (!endpoint) {
    console.error("[Web Pixel] Update the app pixel settings before sending events.");
    return;
  }

  analytics.subscribe("all_events", (event) => {
    console.debug(`[Web Pixel] Event received: ${event.name}`);
    const payload = buildGa4Payload(event);
    if (!payload) return;

    const name = payload.events[0].name;
    void sendPixelEvent(endpoint, settings.ga4Id, payload)
      .then((result) => {
        if (result === "validated") {
          console.debug(`[Web Pixel] Validated ${name} only. No report data sent.`);
        } else {
          console.debug(`[Web Pixel] Server submitted ${name} to GA4.`);
        }
      })
      .catch(() => console.error(`[Web Pixel] Could not submit or validate ${name}.`));
  });
});
