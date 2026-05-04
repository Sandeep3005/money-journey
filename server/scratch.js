import Database from 'better-sqlite3';

const db = new Database('data/money-journey.db');

db.prepare(`
    DELETE FROM components WHERE instrument_name = 'Test Component'
`).run();

const dashboard = db.prepare(`
    SELECT
      j.id,
      COUNT(c.id) as component_count,
      COUNT(CASE WHEN c.nominee_applicable = 1
                 AND c.nominee_status = 'not_done' THEN 1 END) AS flag_count
    FROM journeys j
    LEFT JOIN components c ON c.journey_id = j.id
    LEFT JOIN contributors contrib ON contrib.id = c.contributor_id
    GROUP BY j.id
`).all();
console.log('Dashboard:', dashboard);

