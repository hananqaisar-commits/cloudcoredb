from backend.repositories.resource_repositories import (
    allocate_vm as save_vm,
    create_project as save_project,
    delete_vm as remove_vm,
    get_all_vms,
    get_resource_options,
    update_vm as save_vm_changes
)


def vm_options(user_id):
    return get_resource_options(user_id)


def create_user_project(user_id, name):
    return save_project(user_id, name)


def list_vms(user_id):
    return get_all_vms(user_id)


def allocate_virtual_machine(data):
    return save_vm(data)


def update_virtual_machine(vm_id, data):
    return save_vm_changes(vm_id, data)


def delete_virtual_machine(user_id, vm_id):
    return remove_vm(user_id, vm_id)
