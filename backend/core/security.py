from pwdlib import PasswordHash

password=PasswordHash.recommended()
def password_hash(passwd:str)->str:
    return password.hash(passwd)