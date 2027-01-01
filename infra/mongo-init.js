// infra/mongo-init.js
// Runs once when MongoDB container starts for the first time
db = db.getSiblingDB('watchr_db');
db.createCollection('companies');
db.createCollection('reports');
db.createCollection('raw_data');
db.createCollection('alerts');
print('WatchR DB initialized');
