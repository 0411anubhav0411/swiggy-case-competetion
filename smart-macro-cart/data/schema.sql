PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS menu_item_nutrition (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL,
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  restaurant_active INTEGER NOT NULL CHECK(restaurant_active IN (0,1)),
  confidence TEXT NOT NULL CHECK(confidence IN ('exact','mapped','estimated')),
  source TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK(json_valid(payload_json))
);
CREATE INDEX IF NOT EXISTS menu_active_idx ON menu_item_nutrition(restaurant_active,active);
CREATE TABLE IF NOT EXISTS user_goal (
  user_id TEXT PRIMARY KEY,
  targets_json TEXT NOT NULL CHECK(json_valid(targets_json)),
  allocation_json TEXT NOT NULL CHECK(json_valid(allocation_json))
);
CREATE TABLE IF NOT EXISTS daily_log (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  log_date TEXT NOT NULL,
  meal TEXT NOT NULL CHECK(meal IN ('Breakfast','Lunch','Dinner','Snack')),
  name TEXT NOT NULL,
  nutrients_json TEXT NOT NULL CHECK(json_valid(nutrients_json)),
  source TEXT NOT NULL CHECK(source IN ('manual','cart')),
  PRIMARY KEY(user_id,id)
);
CREATE INDEX IF NOT EXISTS daily_log_date ON daily_log(user_id,log_date);
-- RecommendationQuery and ScoredDish are transient DTOs: never persisted or attached to personal logs.
CREATE TABLE IF NOT EXISTS telemetry (
  id INTEGER PRIMARY KEY, event TEXT NOT NULL, created_at TEXT NOT NULL, payload_json TEXT NOT NULL
);
