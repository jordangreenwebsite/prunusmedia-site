CREATE TABLE IF NOT EXISTS language_daily_stats(day TEXT NOT NULL, course TEXT NOT NULL, signins INTEGER NOT NULL DEFAULT 0, syncs INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,course));
CREATE TABLE IF NOT EXISTS language_stats_settings(id INTEGER PRIMARY KEY CHECK(id=1), started_at TEXT NOT NULL);
INSERT OR IGNORE INTO language_stats_settings(id,started_at) VALUES(1,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
CREATE TRIGGER IF NOT EXISTS langstats_thai_signins_insert AFTER INSERT ON sessions BEGIN
  INSERT INTO language_daily_stats(day,course,signins) VALUES(date('now'),'thai',1) ON CONFLICT(day,course) DO UPDATE SET signins=signins+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_thai_syncs_insert AFTER INSERT ON progress WHEN NEW.rev > 0 BEGIN
  INSERT INTO language_daily_stats(day,course,syncs) VALUES(date('now'),'thai',1) ON CONFLICT(day,course) DO UPDATE SET syncs=syncs+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_thai_syncs_update AFTER UPDATE ON progress WHEN NEW.rev > OLD.rev BEGIN
  INSERT INTO language_daily_stats(day,course,syncs) VALUES(date('now'),'thai',1) ON CONFLICT(day,course) DO UPDATE SET syncs=syncs+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_burmese_signins_insert AFTER INSERT ON burmese_sessions BEGIN
  INSERT INTO language_daily_stats(day,course,signins) VALUES(date('now'),'burmese',1) ON CONFLICT(day,course) DO UPDATE SET signins=signins+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_burmese_syncs_insert AFTER INSERT ON burmese_progress WHEN NEW.rev > 0 BEGIN
  INSERT INTO language_daily_stats(day,course,syncs) VALUES(date('now'),'burmese',1) ON CONFLICT(day,course) DO UPDATE SET syncs=syncs+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_burmese_syncs_update AFTER UPDATE ON burmese_progress WHEN NEW.rev > OLD.rev BEGIN
  INSERT INTO language_daily_stats(day,course,syncs) VALUES(date('now'),'burmese',1) ON CONFLICT(day,course) DO UPDATE SET syncs=syncs+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_karen_signins_insert AFTER INSERT ON karen_sessions BEGIN
  INSERT INTO language_daily_stats(day,course,signins) VALUES(date('now'),'karen',1) ON CONFLICT(day,course) DO UPDATE SET signins=signins+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_karen_syncs_insert AFTER INSERT ON karen_progress WHEN NEW.rev > 0 BEGIN
  INSERT INTO language_daily_stats(day,course,syncs) VALUES(date('now'),'karen',1) ON CONFLICT(day,course) DO UPDATE SET syncs=syncs+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_karen_syncs_update AFTER UPDATE ON karen_progress WHEN NEW.rev > OLD.rev BEGIN
  INSERT INTO language_daily_stats(day,course,syncs) VALUES(date('now'),'karen',1) ON CONFLICT(day,course) DO UPDATE SET syncs=syncs+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_punjabi_signins_insert AFTER INSERT ON punjabi_sessions BEGIN
  INSERT INTO language_daily_stats(day,course,signins) VALUES(date('now'),'punjabi',1) ON CONFLICT(day,course) DO UPDATE SET signins=signins+1;
END;
CREATE TRIGGER IF NOT EXISTS langstats_punjabi_syncs_update AFTER UPDATE ON punjabi_accounts WHEN NEW.rev > OLD.rev BEGIN
  INSERT INTO language_daily_stats(day,course,syncs) VALUES(date('now'),'punjabi',1) ON CONFLICT(day,course) DO UPDATE SET syncs=syncs+1;
END;
