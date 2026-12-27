CREATE TRIGGER IF NOT EXISTS attendees_decrement_total
AFTER DELETE ON attendees
BEGIN
  UPDATE app_stats
  SET attendee_count = CASE WHEN attendee_count > 0 THEN attendee_count - 1 ELSE 0 END
  WHERE id = 1;
END;
