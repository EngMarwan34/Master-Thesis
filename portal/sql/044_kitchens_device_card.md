# 044 kitchens + device card (applied to new project as portal_044_kitchens_device_card)
- locations: floor_ar/floor_en/archived + unique(client_id,name) (sync_001 migration)
- visits: one visit per (scheduled_visit, kitchen) unique indexes
- start_preventive_visit(p_location_id), schedule_kitchens, my_open_visits(location), guard_visit_workflow(location check)
- technician_request_visit, device_card
Second data sync from old site done via one-off script (visits/items/photos/assets + 181 files).
