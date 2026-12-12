import { created, ok, withErrors } from '@/lib/api/respond';
import { requirePermission } from '@/lib/rbac';
import { createRoomSchema, listRoomsQuerySchema } from '@/modules/schedule/schemas';
import { createRoom, listRooms } from '@/modules/schedule/service';

export const dynamic = 'force-dynamic';

export const GET = withErrors(async (req) => {
  await requirePermission(req, 'timetable.view_rooms');
  const url = new URL(req.url);
  const filters = listRoomsQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  return ok(await listRooms(filters));
});

export const POST = withErrors(async (req) => {
  const session = await requirePermission(req, 'schedule.manage');
  const input = createRoomSchema.parse(await req.json().catch(() => ({})));
  return created(await createRoom(session, input));
});
