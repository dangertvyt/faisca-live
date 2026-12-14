.intel_syntax noprefix
.section .text
.global entry
entry:
    sub rsp, 104
    xor eax, eax
    mov dword ptr [rip+exit_code], 1
    mov ecx, 260
    lea rdx, [rip+temp_path]
    call qword ptr [rip+iat_GetTempPathW]
    test eax, eax
    jz fail
    cmp eax, 260
    jae fail
    lea rcx, [rip+temp_path]
    lea rdx, [rip+temp_prefix]
    xor r8d, r8d
    lea r9, [rip+temp_file]
    call qword ptr [rip+iat_GetTempFileNameW]
    test eax, eax
    jz fail
    lea rdi, [rip+script_path]
    lea rsi, [rip+temp_file]
    call append_w
    lea rsi, [rip+ps_extension]
    call append_w
    lea rcx, [rip+temp_file]
    lea rdx, [rip+script_path]
    call qword ptr [rip+iat_MoveFileW]
    test eax, eax
    jz cleanup_temp
    mov dword ptr [rip+script_owned],1
    lea rcx, [rip+script_path]
    mov edx, 0x40000000
    xor r8d, r8d
    xor r9d, r9d
    mov qword ptr [rsp+32], 3
    mov qword ptr [rsp+40], 128
    mov qword ptr [rsp+48], 0
    call qword ptr [rip+iat_CreateFileW]
    cmp rax, -1
    je cleanup_script
    mov rbx, rax
    mov rcx, rbx
    lea rdx, [rip+script_payload]
    mov r8d, script_end - script_payload
    lea r9, [rip+written]
    mov qword ptr [rsp+32], 0
    call qword ptr [rip+iat_WriteFile]
    mov r12d, eax
    mov rcx, rbx
    call qword ptr [rip+iat_CloseHandle]
    test r12d,r12d
    jz cleanup_script
    cmp dword ptr [rip+written], script_end - script_payload
    jne cleanup_script
    lea rcx, [rip+ps_path]
    mov edx, 260
    call qword ptr [rip+iat_GetSystemDirectoryW]
    test eax, eax
    jz cleanup_script
    cmp eax, 200
    jae cleanup_script
    lea rdi, [rip+ps_path]
    lea rdi, [rdi+rax*2]
    lea rsi, [rip+ps_suffix]
    call append_w
    lea rdi, [rip+command]
    lea rsi, [rip+quote]
    call append_w
    lea rsi, [rip+ps_path]
    call append_w
    lea rsi, [rip+ps_args]
    call append_w
    lea rsi, [rip+script_path]
    call append_w
    lea rsi, [rip+quote]
    call append_w
    mov dword ptr [rip+startup],104
    lea rcx,[rip+ps_path]
    lea rdx,[rip+command]
    xor r8d,r8d
    xor r9d,r9d
    mov qword ptr [rsp+32],0
    mov qword ptr [rsp+40],0
    mov qword ptr [rsp+48],0
    mov qword ptr [rsp+56],0
    lea rax,[rip+startup]
    mov qword ptr [rsp+64],rax
    lea rax,[rip+process_info]
    mov qword ptr [rsp+72],rax
    call qword ptr [rip+iat_CreateProcessW]
    test eax,eax
    jz cleanup_script
    mov rcx,qword ptr [rip+process_info]
    mov edx,0xffffffff
    call qword ptr [rip+iat_WaitForSingleObject]
    mov rcx,qword ptr [rip+process_info]
    lea rdx,[rip+exit_code]
    call qword ptr [rip+iat_GetExitCodeProcess]
    mov rcx,qword ptr [rip+process_info+8]
    call qword ptr [rip+iat_CloseHandle]
    mov rcx,qword ptr [rip+process_info]
    call qword ptr [rip+iat_CloseHandle]
cleanup_script:
    cmp dword ptr [rip+script_owned],1
    jne cleanup_temp
    lea rcx,[rip+script_path]
    call qword ptr [rip+iat_DeleteFileW]
    jmp check_result
cleanup_temp:
    lea rcx,[rip+temp_file]
    call qword ptr [rip+iat_DeleteFileW]
check_result:
    cmp dword ptr [rip+exit_code],0
    je done
fail:
    xor ecx,ecx
    lea rdx,[rip+error_message]
    lea r8,[rip+caption]
    mov r9d,0x10
    call qword ptr [rip+iat_MessageBoxW]
done:
    mov ecx,dword ptr [rip+exit_code]
    call qword ptr [rip+iat_ExitProcess]
    int3
# append NUL-terminated UTF-16, leave destination positioned at final NUL.
append_w:
    mov ax, word ptr [rsi]
    mov word ptr [rdi], ax
    test ax, ax
    jz append_done
    add rsi,2
    add rdi,2
    jmp append_w
append_done:
    ret
