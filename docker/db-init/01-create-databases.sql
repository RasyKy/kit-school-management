-- Runs once, when the db volume is first created.
-- kit_dev is for `npm run dev`, kit_test for `npm test` (never the same database).
CREATE DATABASE kit_dev;
CREATE DATABASE kit_test;
