from pwdlib import PasswordHash

password=PasswordHash.recommended()
def password_hash(passwd:str)->str:
    return password.hash(passwd)

def password_matches(passwd:str, hashed_password:str)->bool:
    return password.verify(passwd, hashed_password)
