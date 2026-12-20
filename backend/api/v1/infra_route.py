from fastapi import APIRouter, Depends
from backend.core.security import get_current_user, require_admin
from backend.api.v1.infra_schema import serverCapacity, serverStatus
from backend.services.infra_services import (
    list_availability_zones,
    list_racks,
    list_regions,
    regional_capacity,
    list_servers,
    release_capacity,
    reserve_capacity,
    total_servers,
    update_server_status
)

infra_router=APIRouter(
    prefix="/api/v1/infra",
    tags=["Infrastructure"]
)

@infra_router.get("/regions")
def regions(current_user=Depends(get_current_user)):
    return list_regions()

@infra_router.get("/region-capacity")
def region_capacity(current_user=Depends(require_admin)):
    return regional_capacity()

@infra_router.get("/regions/{region_id}/zones")
def availability_zones(region_id:int, current_user=Depends(get_current_user)):
    return list_availability_zones(region_id)

@infra_router.get("/zones/{zone_id}/racks")
def racks(zone_id:int, current_user=Depends(get_current_user)):
    return list_racks(zone_id)

@infra_router.get("/servers")
def servers(rack_id:int | None = None, current_user=Depends(get_current_user)):
    return list_servers(rack_id)

@infra_router.get("/servers/count")
def server_count(current_user=Depends(get_current_user)):
    return total_servers()

@infra_router.put("/servers/{server_id}/status")
def server_status(server_id:int, data:serverStatus, current_user=Depends(require_admin)):
    update_server_status(server_id, data.status)
    return {"message": "Server status updated"}

@infra_router.post("/servers/{server_id}/reserve")
def reserve_server(server_id:int, capacity:serverCapacity, current_user=Depends(require_admin)):
    reserve_capacity(server_id, capacity)
    return {"message": "Server capacity reserved"}

@infra_router.post("/servers/{server_id}/release")
def release_server(server_id:int, capacity:serverCapacity, current_user=Depends(require_admin)):
    release_capacity(server_id, capacity)
    return {"message": "Server capacity released"}
