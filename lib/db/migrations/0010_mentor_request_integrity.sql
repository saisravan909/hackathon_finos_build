CREATE UNIQUE INDEX "mentor_requests_one_open_team_idx"
  ON "mentor_requests" USING btree ("event_id","team_id")
  WHERE "status" = 'OPEN';