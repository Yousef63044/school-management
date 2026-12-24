'use strict';

function logActivity(db, user, action, entity, label) {
  db.prepare(`INSERT INTO activity_log (user_id, user_name, action, entity, entity_label)
              VALUES (?, ?, ?, ?, ?)`)
    .run(user ? user.id : null, user ? user.name : 'النظام', action, entity, label);
}

module.exports = { logActivity };
