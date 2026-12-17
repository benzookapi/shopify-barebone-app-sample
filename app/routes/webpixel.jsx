import { data } from 'react-router';
import { embeddedPageLoader } from '../lib/embedded.server.js';
import { routeHeaders } from '../lib/http.server.js';
import { getPublicPixelConfig } from '../lib/web-pixel.server.js';
import WebPixel from '../pages/WebPixel.jsx';

export async function loader({ request }) {
  const page = await embeddedPageLoader({ request });
  if (page instanceof Response) return page;
  const { shop } = page.data;
  return data({ shop, pixel: getPublicPixelConfig(shop) }, page.init);
}

export const headers = routeHeaders;

export default WebPixel;
