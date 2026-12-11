import { withErrors } from '@/lib/api/respond';
import { requireSession } from '@/lib/rbac';
import { changePasswordSchema } from '@/modules/platform/schemas';
import { changeOwnPassword } from '@/modules/platform/service';

export const dynamic = 'force-dynamic';

// POST /api/v1/me/password: change own password. Works while a password change is still pending.
export const POST = withErrors(async (req) => {
  const session = await requireSession(req, { allowPasswordChangePending: true });
  const input = changePasswordSchema.parse(await req.json().catch(() => ({})));
  const cookies = await changeOwnPassword(req.headers, session, input);

  const response = new Response(null, { status: 204 });
  // The old session was revoked; pass on the cookie of the new one so this browser stays signed in.
  for (const cookie of cookies.getSetCookie()) response.headers.append('set-cookie', cookie);
  return response;
});
