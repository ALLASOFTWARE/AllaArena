import os
import pty
import select
import subprocess
import sys
import time

if os.environ.get('ARENA_DISPOSABLE_TEST') != '1':
    raise SystemExit('Exige cluster descartável explícito')

password = 'senha sintética longa'.encode()
steps = [
    (b'Nome: ', b'Teste\n'),
    (b'E-mail: ', b'admin@example.invalid\n'),
    ('Senha (mínimo de 12 caracteres): '.encode(), password + b'\n'),
    (b'Confirme a senha: ', password + b'\n'),
]

def run():
    master, slave = pty.openpty()
    process = subprocess.Popen(['node', 'scripts/bootstrap-superadmin.js'], stdin=slave, stdout=slave, stderr=slave, close_fds=True)
    os.close(slave)
    output = b''
    sent = 0
    deadline = time.monotonic() + 15
    try:
        while time.monotonic() < deadline:
            readable, _, _ = select.select([master], [], [], 0.1)
            if readable:
                try:
                    chunk = os.read(master, 4096)
                except OSError:
                    break
                if not chunk:
                    break
                output += chunk
                if sent < len(steps) and steps[sent][0] in output:
                    os.write(master, steps[sent][1])
                    sent += 1
            if process.poll() is not None:
                break
        if process.poll() is None:
            process.kill()
            raise RuntimeError('Tempo esgotado no bootstrap interativo')
        process.wait()
        if sent != len(steps) or password in output:
            raise RuntimeError('Interação inválida ou senha exibida no terminal')
        return process.returncode, output
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        os.close(master)

first, first_output = run()
second, second_output = run()
if first != 0 or b'Primeiro superadmin criado.' not in first_output:
    raise SystemExit('Primeiro bootstrap falhou')
if second == 0 or b'Bootstrap indispon' not in second_output:
    raise SystemExit('Bootstrap repetido não foi recusado')
print('Bootstrap interativo: criação, senha oculta e recusa de repetição aprovadas.')
