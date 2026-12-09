/* The table lists the Camp Office works from.

   These are shared across several of the admin modules, so they live here
   rather than in whichever one happens to use them first. EXPORTABLE drives
   both the CSV export and the row counts on the overview panel; the two
   CHILDREN lists say what has to be cleared before a member or an event can
   be deleted without orphaning rows. */

export const EXPORTABLE = [
  'trip', 'stages', 'members', 'events', 'field_trip_details', 'event_rsvps',
  'field_trip_signups', 'payments', 'packing_templates', 'packing_group_items',
  'packing_personal_items', 'flights', 'statuses', 'announcements', 'polls',
  'poll_options', 'poll_votes', 'info_blocks', 'dining_reservations',
  'shared_notes', 'activity', 'merit_badges', 'member_badges',
];

// Tables that actually carry an is_sample column. Child rows such as
// event_rsvps and payments do not: they are cleared via their parent member
// or event below.
export const SAMPLE_TABLES = [
  'activity', 'shared_notes', 'dining_reservations', 'polls', 'announcements',
  'statuses', 'packing_group_items', 'flights', 'events', 'members',
];

// Child rows hanging off a sample member, and off a sample event.
export const MEMBER_CHILDREN = ['payments', 'field_trip_signups', 'event_rsvps', 'statuses',
                         'packing_personal_items', 'flights', 'poll_votes',
                         'fantasy_picks', 'member_badges'];
export const EVENT_CHILDREN = ['payments', 'field_trip_signups', 'event_rsvps', 'field_trip_details'];

