from backend.repositories.infra_repositories import (
    count_servers,
    get_availability_zones,
    get_racks,
    get_regions,
    get_region_capacity,
    get_servers,
    release_server_capacity,
    reserve_server_capacity,
    set_server_status
)

def list_regions():
    return get_regions()

def list_availability_zones(region_id):
    return get_availability_zones(region_id)

def list_racks(zone_id):
    return get_racks(zone_id)

def list_servers(rack_id=None):
    return get_servers(rack_id)

def total_servers():
    return count_servers()

def regional_capacity():
    return get_region_capacity()

def update_server_status(server_id, status):
    return set_server_status(server_id, status)

def reserve_capacity(server_id, capacity):
    return reserve_server_capacity(server_id, capacity.cpu, capacity.ram_gb, capacity.disk_gb)

def release_capacity(server_id, capacity):
    return release_server_capacity(server_id, capacity.cpu, capacity.ram_gb, capacity.disk_gb)
