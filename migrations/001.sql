-- SQLite ≥3.38. Applied once under BEGIN IMMEDIATE by Store.
CREATE TABLE simulation (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  epoch TEXT NOT NULL, now INTEGER NOT NULL, roads TEXT NOT NULL CHECK(json_valid(roads))
) STRICT;
CREATE TABLE facilities (
  id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_extract(data,'$.id')=id)
) STRICT;
CREATE TABLE incidents (
  id TEXT PRIMARY KEY, version INTEGER NOT NULL CHECK(version>=0),
  data TEXT NOT NULL CHECK(json_extract(data,'$.id')=id AND json_extract(data,'$.version')=version)
) STRICT;
CREATE TABLE claims (
  caseId TEXT NOT NULL REFERENCES incidents(id),
  facility TEXT NOT NULL REFERENCES facilities(id),
  resource TEXT NOT NULL, until INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active','released','consumed'))
) STRICT;
CREATE UNIQUE INDEX one_active_resource ON claims(caseId,resource) WHERE status='active';
CREATE INDEX by_facility ON claims(facility,resource,status);
CREATE TABLE events (
  seq INTEGER PRIMARY KEY, at INTEGER NOT NULL, caseId TEXT NOT NULL REFERENCES incidents(id),
  version INTEGER NOT NULL, role TEXT NOT NULL, type TEXT NOT NULL, reason TEXT NOT NULL, key TEXT NOT NULL
) STRICT;
CREATE INDEX case_history ON events(caseId,seq);
CREATE TABLE receipts (
  key TEXT PRIMARY KEY, fingerprint TEXT NOT NULL,
  caseId TEXT NOT NULL REFERENCES incidents(id), version INTEGER NOT NULL, nonce TEXT
) STRICT;
CREATE TABLE links (
  hash TEXT PRIMARY KEY, caseId TEXT NOT NULL REFERENCES incidents(id), expires INTEGER NOT NULL
) STRICT;
PRAGMA user_version=1;
