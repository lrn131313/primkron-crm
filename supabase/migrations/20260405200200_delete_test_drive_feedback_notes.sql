-- Cleanup: remove feedback-type notes from test_drive_notes (moved to dedicated tabs)
DELETE FROM test_drive_notes WHERE note_type = 'feedback';
