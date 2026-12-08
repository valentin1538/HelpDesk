/** Noms des rooms Socket.io (cf. socket/index.js). */
export const rooms = Object.freeze({
  staff: 'staff',
  user: (id) => `user:${id}`,
  ticket: (id) => `ticket:${id}`,
  ticketStaff: (id) => `ticket:${id}:staff`,
});
