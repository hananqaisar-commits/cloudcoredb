from fastapi import APIRouter

from backend.api.v1.resource_schema import allocateVm, updateVm
from backend.services.resource_services import (
    allocate_virtual_machine,
    delete_virtual_machine,
    list_vms,
    update_virtual_machine,
    vm_options
)


resource_router = APIRouter(
    prefix="/api/v1/resources",
    tags=["Resources"]
)


@resource_router.get("/options")
def resource_choices(user_id: int):
    return vm_options(user_id)


@resource_router.get("/vms")
def virtual_machines(user_id: int):
    return list_vms(user_id)


@resource_router.post("/vms", status_code=201)
def create_virtual_machine(data: allocateVm):
    allocate_virtual_machine(data)
    return {"message": "Virtual machine allocated"}


@resource_router.put("/vms/{vm_id}")
def change_virtual_machine(vm_id: int, data: updateVm):
    update_virtual_machine(vm_id, data)
    return {"message": "Virtual machine updated"}


@resource_router.delete("/vms/{vm_id}")
def remove_virtual_machine(vm_id: int, user_id: int):
    delete_virtual_machine(user_id, vm_id)
    return {"message": "Virtual machine deleted and capacity released"}
