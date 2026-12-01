ALTER TABLE profiles ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN photo TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE personal_places (account_id TEXT NOT NULL REFERENCES profiles(account_id), id TEXT NOT NULL, name TEXT NOT NULL, address TEXT NOT NULL, PRIMARY KEY (account_id,id));
--> statement-breakpoint
CREATE TABLE direct_rooms (first_id TEXT NOT NULL, second_id TEXT NOT NULL, code TEXT NOT NULL REFERENCES rooms(code), PRIMARY KEY(first_id,second_id));
--> statement-breakpoint
ALTER TABLE room_archives ADD COLUMN custom_places TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE room_archives ADD COLUMN description TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE room_archives ADD COLUMN geometry TEXT;
