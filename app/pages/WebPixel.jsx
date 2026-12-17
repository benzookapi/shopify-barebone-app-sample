import { useState } from 'react';
import { useLoaderData } from 'react-router';
import { callDirectAdminGraphql } from '../utils/direct-admin-graphql';
import { getAdminFromShop } from '../utils/shop';

// An existing pixel may still have legacy settings. Only request its ID.
const GET_WEB_PIXEL = `query CurrentWebPixel {
  webPixel { id }
}`;

const CREATE_WEB_PIXEL = `mutation WebPixelCreate($webPixel: WebPixelInput!) {
  webPixelCreate(webPixel: $webPixel) {
    userErrors { message }
    webPixel { id }
  }
}`;

const UPDATE_WEB_PIXEL = `mutation WebPixelUpdate($id: ID!, $webPixel: WebPixelInput!) {
  webPixelUpdate(id: $id, webPixel: $webPixel) {
    userErrors { message }
    webPixel { id }
  }
}`;

export default function WebPixel() {
  const { shop, pixel } = useLoaderData();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function savePixel(update) {
    if (!pixel || busy) return;
    setBusy(true);
    setResult(null);
    try {
      let pixelId;
      if (update) {
        const current = await callDirectAdminGraphql(GET_WEB_PIXEL);
        if (current.errors?.length || !current.data?.webPixel?.id) {
          setResult({ tone: 'warning', message: 'Could not find the app pixel. Check Customer events before creating one.' });
          return;
        }
        pixelId = current.data.webPixel.id;
      }
      const webPixel = { settings: JSON.stringify(pixel.settings) };
      const response = update
        ? await callDirectAdminGraphql(UPDATE_WEB_PIXEL, { id: pixelId, webPixel })
        : await callDirectAdminGraphql(CREATE_WEB_PIXEL, { webPixel });
      const saved = update ? response.data?.webPixelUpdate : response.data?.webPixelCreate;
      if (response.errors?.length || !saved?.webPixel?.id || saved.userErrors?.length) {
        setResult({ tone: 'critical', message: saved?.userErrors?.[0]?.message || 'Check the app permissions and deployed pixel settings.' });
        return;
      }
      setResult({ tone: 'success', message: update ? 'Web pixel updated.' : 'Web pixel created.' });
    } catch {
      setResult({ tone: 'critical', message: 'Could not save the app pixel. Check Customer events before retrying.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <s-page heading="Web Pixel for Google Analytics 4">
      <s-section heading="GA4 web stream">
        <s-stack gap="base">
          <s-paragraph>
            Match the Measurement ID in <s-link href="https://analytics.google.com/" target="_blank">Google Analytics</s-link> under Admin → Data streams → Web.
            The app server sends events to GA4 and keeps the API secret private.
          </s-paragraph>
          {pixel ? (
            <>
              <s-text type="strong">Measurement ID · {pixel.settings.ga4Id}</s-text>
              {pixel.validateOnly ? (
                <s-banner tone="info" heading="Validation only">
                  Validated events do not appear in reports. Set GA4_DEBUG to false on the server to collect events.
                </s-banner>
              ) : (
                <s-badge tone="success">Collection enabled on the server</s-badge>
              )}
            </>
          ) : (
            <s-banner tone="warning" heading="Server configuration required">
              Configure GA4_SHOP_DOMAIN, GA4_MEASUREMENT_ID and GA4_API_SECRET for this store on the app server.
              Check GA4_PROXY_PATH if you customized the app proxy.
            </s-banner>
          )}
        </s-stack>
      </s-section>
      {pixel && (
        <s-section heading="Register the app pixel">
          <s-stack gap="base">
            <s-paragraph>
              Create a pixel for a new installation. To replace an existing pixel’s settings, choose Update.
              Revoke any secret previously stored in pixel settings.
            </s-paragraph>
            {busy ? (
              <s-spinner accessibilityLabel="Saving the web pixel"></s-spinner>
            ) : (
              <s-stack direction="inline" gap="base">
                <s-button variant="primary" onClick={() => savePixel(false)}>Create your Web Pixel</s-button>
                <s-button onClick={() => savePixel(true)}>Update existing pixel</s-button>
              </s-stack>
            )}
            {result && <s-banner tone={result.tone}>{result.message}</s-banner>}
          </s-stack>
        </s-section>
      )}
      <s-section heading="Verify delivery">
        <s-stack gap="base">
          <s-paragraph>
            Check the app pixel in <s-link href={`https://${getAdminFromShop(shop)}/settings/customer_events`} target="_blank">Customer events</s-link>.
            Open the <s-link href={`https://${shop}`} target="_blank">storefront</s-link> and filter the browser console for [Web Pixel] with verbose logs enabled.
          </s-paragraph>
          <s-paragraph>
            Add a product to the cart and start checkout. In collection mode, confirm the events in GA4 Realtime.
            A successful request alone does not confirm reporting.
          </s-paragraph>
          <s-link href="https://shopify.dev/docs/apps/build/marketing-analytics/pixels" target="_blank">Shopify Web Pixels documentation</s-link>
        </s-stack>
      </s-section>
    </s-page>
  );
}
