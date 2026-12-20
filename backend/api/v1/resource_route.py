from fastapi import APIRouter, Depends
from backend.core.security import get_current_user, require_admin

from backend.api.v1.resource_schema import allocateVm, createProject, updateVm
from backend.services.resource_services import (
    allocate_virtual_machine,
    create_user_project,
    delete_virtual_machine,
    list_vms,
    update_virtual_machine,
    vm_options
)
from backend.repositories.resource_repositories import get_all_volumes, get_recent_activity


resource_router = APIRouter(
    prefix="/api/v1/resources",
    tags=["Resources"]
)


@resource_router.get("/options")
def resource_choices(current_user=Depends(get_current_user)):
    return vm_options(current_user["user_id"])


@resource_router.post("/projects", status_code=201)
def create_project(data: createProject, current_user=Depends(get_current_user)):
    project_id = create_user_project(current_user["user_id"], data.name)
    return {"project_id": project_id, "message": "Project created"}


@resource_router.get("/vms")
def virtual_machines(current_user=Depends(get_current_user)):
    return list_vms(current_user["user_id"])


@resource_router.get("/activity")
def recent_activity(current_user=Depends(require_admin)):
    return get_recent_activity()


@resource_router.get("/volumes")
def volumes(current_user=Depends(get_current_user)):
    return get_all_volumes(current_user["user_id"])


@resource_router.post("/vms", status_code=201)
def create_virtual_machine(data: allocateVm, current_user=Depends(get_current_user)):
    return allocate_virtual_machine(data.model_copy(update={"user_id": current_user["user_id"]}))


@resource_router.put("/vms/{vm_id}")
def change_virtual_machine(vm_id: int, data: updateVm, current_user=Depends(get_current_user)):
    update_virtual_machine(vm_id, data.model_copy(update={"user_id": current_user["user_id"]}))
    return {"message": "Virtual machine updated"}


@resource_router.delete("/vms/{vm_id}")
def remove_virtual_machine(vm_id: int, current_user=Depends(get_current_user)):
    delete_virtual_machine(current_user["user_id"], vm_id)
    return {"message": "Virtual machine deleted and capacity released"}
