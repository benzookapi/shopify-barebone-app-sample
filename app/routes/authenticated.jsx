import { json } from '../lib/http.server.js';
import { requireAdminShop } from '../lib/session-token.server.js';
import { getBearerToken } from '../lib/shopify-auth.server.js';

export async function loader({ request }) {
  const token = getBearerToken(request);
  const context = await requireAdminShop(token);

  if (!context.ok) {
    return json({
      request_url: new URL(request.url).pathname,
      authentication_bearer: '',
      result: {
        signature_verified: false,
        signature_generated: '',
        shop_from_payload: '',
        access_token: '',
        message: context.response.result.message,
      },
    }, { status: context.status });
  }

  return json({
    request_url: new URL(request.url).pathname,
    authentication_bearer: token,
    result: {
      signature_verified: true,
      signature_generated: token.split('.')[2],
      shop_from_payload: context.shop,
      access_token: context.shopData.access_token,
      message: 'Successfully authorized!',
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}
