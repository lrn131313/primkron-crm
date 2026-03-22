-- Fix existing data: ensure only one primary image per car
WITH ranked AS (
  SELECT id, car_id,
    ROW_NUMBER() OVER (PARTITION BY car_id ORDER BY display_order, created_at) as rn
  FROM car_images
)
UPDATE car_images 
SET is_primary = (ranked.rn = 1)
FROM ranked
WHERE car_images.id = ranked.id;