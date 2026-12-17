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

const DELETE_WEB_PIXEL = `mutation WebPixelDelete($id: ID!) {
  webPixelDelete(id: $id) {
    userErrors { message }
    deletedWebPixelId
  }
}`;

export default function WebPixel() {
  const { shop, pixel } = useLoaderData();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function managePixel(action) {
    if (busy || (!pixel && action !== 'delete')) return;
    setBusy(true);
    setResult(null);
    try {
      let pixelId;
      if (action !== 'create') {
        const current = await callDirectAdminGraphql(GET_WEB_PIXEL);
        if (current.errors?.length || !current.data?.webPixel?.id) {
          setResult({ tone: 'warning', message: 'Could not find the app pixel. Check Customer events.' });
          return;
        }
        pixelId = current.data.webPixel.id;
      }
      if (action === 'delete') {
        const { data, errors } = await callDirectAdminGraphql(DELETE_WEB_PIXEL, { id: pixelId });
        const deleted = data?.webPixelDelete;
        if (errors?.length || deleted?.userErrors?.length || deleted?.deletedWebPixelId !== pixelId) {
          setResult({ tone: 'critical', message: deleted?.userErrors?.[0]?.message || 'Could not delete the app pixel. Check Customer events.' });
          return;
        }
        setResult({ tone: 'success', message: 'Web pixel deleted. You can create it again.' });
        return;
      }
      const update = action === 'update';
      const webPixel = { settings: JSON.stringify(pixel) };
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
      setResult({ tone: 'critical', message: 'Could not confirm the change. Check Customer events before retrying.' });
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
            The app server keeps the API secret private.
          </s-paragraph>
          {pixel ? (
            <>
              <s-text type="strong">Measurement ID · {pixel.ga4Id}</s-text>
              <s-banner tone="info" heading="Validation only">
                This sample always uses the GA4 validation endpoint. Events do not appear in Realtime or other reports.
              </s-banner>
            </>
          ) : (
            <s-banner tone="warning" heading="Server configuration required">
              Set GA4_MEASUREMENT_ID and GA4_API_SECRET on the app server.
            </s-banner>
          )}
        </s-stack>
      </s-section>
      <s-section heading="Manage the app pixel">
        <s-stack gap="base">
          {pixel && (
            <s-paragraph>
              Create a pixel or update an existing pixel’s settings.
              Revoke any secret previously stored in pixel settings.
            </s-paragraph>
          )}
          {busy ? (
            <s-spinner accessibilityLabel="Processing the web pixel request"></s-spinner>
          ) : (
            <s-stack direction="inline" gap="base">
              {pixel && <s-button variant="primary" onClick={() => managePixel('create')}>Create your Web Pixel</s-button>}
              {pixel && <s-button onClick={() => managePixel('update')}>Update existing pixel</s-button>}
              <s-button tone="critical" commandFor="delete-pixel" command="--show">Delete pixel</s-button>
            </s-stack>
          )}
          {result && <s-banner tone={result.tone}>{result.message}</s-banner>}
          <s-modal id="delete-pixel" heading="Delete this app’s web pixel?">
            <s-paragraph>
              This app will stop receiving customer events from {shop} until you create the pixel again.
              Your GA4 server settings will stay in place.
            </s-paragraph>
            <s-button slot="secondary-actions" commandFor="delete-pixel" command="--hide">Cancel</s-button>
            <s-button slot="primary-action" variant="primary" tone="critical" commandFor="delete-pixel" command="--hide" onClick={() => managePixel('delete')}>
              Delete pixel
            </s-button>
          </s-modal>
        </s-stack>
      </s-section>
      <s-section heading="Verify events">
        <s-stack gap="base">
          <s-paragraph>
            Check the app pixel in <s-link href={`https://${getAdminFromShop(shop)}/settings/customer_events`} target="_blank">Customer events</s-link>.
            Open the <s-link href={`https://${shop}`} target="_blank">storefront</s-link> and filter the browser console for [Web Pixel] with verbose logs enabled.
          </s-paragraph>
          <s-paragraph>
            Add a product to the cart and start checkout. Look for “Validated add_to_cart” and “Validated begin_checkout” in the console.
          </s-paragraph>
          <s-link href="https://shopify.dev/docs/apps/build/marketing-analytics/pixels" target="_blank">Dev. doc</s-link>
        </s-stack>
      </s-section>
    </s-page>
  );
}
