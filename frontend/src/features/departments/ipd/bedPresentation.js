export const bedAppearance = status => ({ AVAILABLE: 'available', OCCUPIED: 'occupied', MAINTENANCE: 'cleaning', INACTIVE: 'reserved' }[status] || 'reserved');

export function groupBedRooms(beds) {
  const groups = new Map();
  for (const bed of beds) {
    // Room and ward names are only unique within a branch. Do not mix branches
    // or infer an unrecorded floor from an arbitrary room number.
    const key = JSON.stringify([bed.branchId, bed.wardName]);
    if (!groups.has(key)) groups.set(key, { key, branch: bed.branch?.name || 'Branch not recorded', ward: bed.wardName, rooms: new Map(), beds: [] });
    const group = groups.get(key);
    group.beds.push(bed);
    if (!group.rooms.has(bed.roomNumber)) group.rooms.set(bed.roomNumber, []);
    group.rooms.get(bed.roomNumber).push(bed);
  }
  return [...groups.values()];
}
