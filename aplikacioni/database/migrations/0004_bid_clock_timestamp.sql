-- GD Auctions · bid timestamps follow the real serialisation order.
--
-- now() is the START time of the transaction. A bid whose transaction started earlier but then
-- waited on the auction row lock (SELECT … FOR UPDATE) was stamped earlier than the bid it actually
-- followed, so "order by created_at" could show a higher bid before a lower one.
-- clock_timestamp() is read when the row is inserted, i.e. after the lock is held, so timestamps
-- are monotonic in the order the bids were accepted.
CREATE OR REPLACE FUNCTION gd_bid_server_time() RETURNS trigger AS $$
BEGIN
  NEW.created_at := clock_timestamp();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
