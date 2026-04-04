-- Add polymorphic entity linking to tasks
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS linked_entity_type text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS linked_entity_id uuid;

-- Validate entity type values
ALTER TABLE tasks ADD CONSTRAINT tasks_linked_entity_type_check
  CHECK (linked_entity_type IS NULL OR linked_entity_type IN (
    'customer', 'sale', 'service', 'test_drive', 'contract'
  ));

-- Ensure both or neither are set
ALTER TABLE tasks ADD CONSTRAINT tasks_linked_entity_both_or_neither
  CHECK (
    (linked_entity_type IS NULL AND linked_entity_id IS NULL) OR
    (linked_entity_type IS NOT NULL AND linked_entity_id IS NOT NULL)
  );
