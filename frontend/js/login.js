document.addEventListener("DOMContentLoaded", () => {

    const loginForm = document.getElementById("login-form");
    const errorMessage = document.getElementById("error-message");
    const togglePassword = document.getElementById('togglePassword');
    const passwordInput = document.getElementById('password'); 

    if (togglePassword && passwordInput) {
        togglePassword.addEventListener('click', function () {
            const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
            passwordInput.setAttribute('type', type);
            this.classList.toggle('fa-eye');
            this.classList.toggle('fa-eye-slash');
        });
    }

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        errorMessage.style.display = 'none';

        const username = document.getElementById("username").value;
        const password = passwordInput.value;
        const recaptchaToken = loginForm.elements['g-recaptcha-response'].value;

        try {
            const response = await fetch('http://localhost:3001/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username: username,
                    password: password,
                    'g-recaptcha-response': recaptchaToken 
                })
            });

            const dataRespuesta = await response.json();

            if (response.ok) {
               
                localStorage.setItem('token', dataRespuesta.token);
                localStorage.setItem('usuario', JSON.stringify(dataRespuesta.usuario));
                redirigirPorRol(dataRespuesta.usuario.rol);

            } else if (dataRespuesta.necesitaVerificacion) {
                alert(dataRespuesta.error); 
                localStorage.setItem('token_verificacion', dataRespuesta.token);
                mostrarModalVerificacion();

            } else if (dataRespuesta.cambiarContrasena) {
                localStorage.setItem('token', dataRespuesta.token);
                const usuarioData = {
                    id: dataRespuesta.usuarioId,
                    rol: dataRespuesta.rol,
                    username: username,
                    cve_relacionada: (dataRespuesta.usuario ? dataRespuesta.usuario.cve_relacionada : '')
                };
                localStorage.setItem('usuario', JSON.stringify(usuarioData));
                mostrarModalCambioPwd();

            } else {
                errorMessage.textContent = dataRespuesta.error || `Error ${response.status}`;
                errorMessage.style.display = 'block';
            }
        } catch (err) {
            console.error('Error en el fetch del login:', err);
            errorMessage.textContent = 'No se pudo conectar con el servidor.';
            errorMessage.style.display = 'block';
        }
    });

    function redirigirPorRol(rol) {
        if (rol === 'ADMIN') window.location.href = 'admin-dashboard.html';
        else if (rol === 'ALUMNO') window.location.href = 'index.html';
        else if (rol === 'PROFESOR') window.location.href = 'profesor-dashboard.html';
    }

    function mostrarModalCambioPwd() {
        const modal = document.createElement('div');

       
        modal.innerHTML = `
            <div id="overlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;z-index:9999;backdrop-filter: blur(3px);animation: fadeIn 0.3s ease;">
                <div style="background:#ffffff;padding:30px 25px;border-radius:16px;width:360px;max-width:90%;box-shadow:0 6px 20px rgba(0,0,0,0.2);font-family:'Segoe UI',sans-serif;transform:scale(0.9);animation: popUp 0.3s ease forwards;">
                    
                    <h2 style="color:#333;margin-bottom:10px;text-align:center;">🔒 Actualiza tu contraseña</h2>
                    <p style="color:#555;font-size:14px;margin-bottom:20px;text-align:center;">
                        Tu contraseña ha expirado o necesita actualizarse.
                    </p>

                    <input id="nuevaPwd" type="password" placeholder="Nueva contraseña"
                           style="width:100%;padding:10px 12px;border:1px solid #ccc;border-radius:8px;font-size:15px;outline:none;margin-bottom:15px;transition:0.3s;">
                    
                    <div id="password-requirements" style="text-align:left;font-size:13px;color:#555;margin-bottom:20px;padding-left:10px;">
                        <p style="margin:0 0 8px 0;font-weight:600;">La contraseña debe contener:</p>
                        <ul style="margin:0;padding-left:20px;line-height:1.6;">
                            <li id="req-length">Mínimo 8 caracteres</li>
                            <li id="req-lower">Una letra minúscula</li>
                            <li id="req-upper">Una letra mayúscula</li>
                            <li id="req-number">Un número</li>
                            <li id="req-symbol">Un símbolo (ej. !@#$%)</li>
                        </ul>
                    </div>
                    <button id="guardarPwd" style="background:#0078ff;color:white;font-weight:600;border:none;padding:10px 0;width:100%;border-radius:8px;cursor:pointer;font-size:15px;transition:0.3s;">Guardar</button>
                    <button id="cancelarPwd" style="margin-top:10px;background:#f0f0f0;color:#555;border:none;padding:8px 0;width:100%;border-radius:8px;cursor:pointer;font-size:14px;transition:0.3s;">Cancelar</button>
                </div>
            </div>

            <style>
                @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
                @keyframes popUp { from { transform: scale(0.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }
                #nuevaPwd:focus { border-color:#0078ff; box-shadow:0 0 5px rgba(0,120,255,0.4); }
                #guardarPwd:hover { background:#005ad1; }
                #cancelarPwd:hover { background:#e4e4e4; }

                /* --- CSS PARA REGLAS --- */
                #password-requirements ul { list-style-type: none; }
                #password-requirements li {
                    position: relative;
                    padding-left: 22px; 
                    color: #D9534F; /* Rojo (no válido) */
                    transition: color 0.3s ease;
                }
                #password-requirements li::before {
                    content: '❌'; /* Icono "mal" */
                    position: absolute;
                    left: 0;
                    transition: content 0.3s ease;
                }
                #password-requirements li.valid {
                    color: #5CB85C; /* Verde (válido) */
                }
                #password-requirements li.valid::before {
                    content: '✅'; /* Icono "bien" */
                }
                /* --- FIN CSS --- */
            </style>
        `;
        document.body.appendChild(modal);

        const nuevaPwdInput = document.getElementById('nuevaPwd');
        const reqLength = document.getElementById('req-length');
        const reqLower = document.getElementById('req-lower');
        const reqUpper = document.getElementById('req-upper');
        const reqNumber = document.getElementById('req-number');
        const reqSymbol = document.getElementById('req-symbol');

        const lowerRegex = /[a-z]/;
        const upperRegex = /[A-Z]/;
        const numberRegex = /[0-9]/;
        const symbolRegex = /[!@#$%^&*]/; 

        nuevaPwdInput.addEventListener('input', () => {
            const password = nuevaPwdInput.value;
            reqLength.classList.toggle('valid', password.length >= 8);
            reqLower.classList.toggle('valid', lowerRegex.test(password));
            reqUpper.classList.toggle('valid', upperRegex.test(password));
            reqNumber.classList.toggle('valid', numberRegex.test(password));
            reqSymbol.classList.toggle('valid', symbolRegex.test(password));
        });

        document.getElementById('guardarPwd').addEventListener('click', async () => {
            const nuevaPwd = document.getElementById('nuevaPwd').value;

            const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,}$/;
            if (!passwordRegex.test(nuevaPwd)) {
                return alert('La contraseña no cumple con todos los requisitos de seguridad.');
            }

            const token = localStorage.getItem('token');

            try {
                const res = await fetch('http://localhost:3001/api/usuarios/cambiar-forzado', {
                    method: 'PUT', 
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ nuevaPassword: nuevaPwd, confirmPassword: nuevaPwd })
                });

                const result = await res.json();

                if (res.ok) {
                    alert(result.mensaje || 'Contraseña actualizada correctamente');

                    localStorage.setItem('token', result.token); 
                    localStorage.setItem('usuario', JSON.stringify(result.usuario)); 

                    modal.remove();

                    redirigirPorRol(result.usuario.rol);

                } else {
                    alert(result.error || 'Error al actualizar.');
                }

            } catch (err) {
                console.error(err);
                alert('Error interno del servidor al procesar el cambio de contraseña.');
            }
        });

        document.getElementById('cancelarPwd').addEventListener('click', () => {
            modal.remove();
        });
    }

 
    function mostrarModalVerificacion() {
        const modal = document.createElement('div');
        modal.innerHTML = `
            <div id="overlay-verificacion" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;z-index:9999;backdrop-filter: blur(3px);">
                <div style="background:#ffffff;padding:30px 25px;border-radius:16px;width:360px;max-width:90%;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,0.2);font-family:'Segoe UI',sans-serif;">
                    
                    <h2 style="color:#333;margin-bottom:10px;">Verifica tu Cuenta</h2>
                    <p style="color:#555;font-size:14px;margin-bottom:20px;">
                        Ingresa el código de 6 dígitos que te proporcionó el administrador.
                    </p>

                    <input id="codigoVerificacion" type="text"
                           placeholder="123456"
                           style="width:100%;padding:10px 12px;border:1px solid #ccc;border-radius:8px;font-size:1.5em;outline:none;margin-bottom:15px;text-align:center;letter-spacing: 3px;">
                    
                    <button id="verificarCodigoBtn" style="background:#0078ff;color:white;font-weight:600;border:none;padding:10px 0;width:100%;border-radius:8px;cursor:pointer;font-size:15px;">Verificar y Entrar</button>
                    <p id="verificacionFeedback" style="font-size:14px; color: #D9534F; margin-top:15px;"></p>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        document.getElementById('verificarCodigoBtn').addEventListener('click', async () => {
            const codigo = document.getElementById('codigoVerificacion').value;
            const feedback = document.getElementById('verificacionFeedback');
            const token = localStorage.getItem('token_verificacion'); 

            if (!codigo) {
                feedback.textContent = 'Por favor, ingresa el código.';
                return;
            }

            try {
                const res = await fetch('http://localhost:3001/api/usuarios/verificar-codigo', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}` 
                    },
                    body: JSON.stringify({ codigo: codigo })
                });

                const result = await res.json();

                if (res.ok) {
                    alert('¡Cuenta verificada con éxito! Ahora debes cambiar tu contraseña.');

                    localStorage.setItem('token', result.token);
                    localStorage.setItem('usuario', JSON.stringify(result.usuario));
                    localStorage.removeItem('token_verificacion'); 

                    modal.remove();

                    mostrarModalCambioPwd();

                } else {
                    feedback.textContent = result.error;
                }
            } catch (err) {
                console.error(err);
                feedback.textContent = 'Error de conexión. Intenta de nuevo.';
            }
        });
    }
    

}); 
