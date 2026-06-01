document.addEventListener("DOMContentLoaded", () => {

    function manejarErrorAutenticacion(response) {
        if (response.status === 401 || response.status === 403) {
            console.error(">>> ERROR AUTENTICACION DETECTADO <<< STATUS:", response.status);
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
            return true;
        }
        if (response.status === 412) {
            console.error(">>> CAMBIO DE CONTRASEÑA FORZADO DETECTADO (412) <<< Redirigiendo a pantalla de cambio.");
            window.location.href = 'cambiar-contrasena-forzado.html';
            return true;
        }
        return false;
    }

    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ADMIN') {
        window.location.href = 'login.html'; return;
    }
    const usuario = JSON.parse(usuarioString);
    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    const form = document.getElementById('registrar-alumno-form');
    const feedbackMessage = document.getElementById('feedback-message');
    const matriculaInput = document.getElementById('matricula');

    if (matriculaInput) {
        const prefix = 'A';
        const randomPart = Math.floor(1000000 + Math.random() * 9000000);
        matriculaInput.value = prefix + randomPart;
    }
   
    function initializePasswordToggle(toggleBtnId, inputId) {
        const toggleButton = document.getElementById(toggleBtnId);
        const passwordInput = document.getElementById(inputId);

        if (toggleButton && passwordInput) {
            toggleButton.addEventListener('click', function () {
                const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
                passwordInput.setAttribute('type', type);

                this.classList.toggle('fa-eye');
                this.classList.toggle('fa-eye-slash');
            });
        }
    }

    initializePasswordToggle('togglePassword', 'password');
    initializePasswordToggle('toggleConfirmPassword', 'confirmPassword');

    if (form) {

        const passwordInput = document.getElementById('password');
        const reqsContainer = document.getElementById('password-requirements');

        if (passwordInput && reqsContainer) {
            const reqLength = document.getElementById('req-length');
            const reqLower = document.getElementById('req-lower');
            const reqUpper = document.getElementById('req-upper');
            const reqNumber = document.getElementById('req-number');
            const reqSymbol = document.getElementById('req-symbol');
            const lowerRegex = /[a-z]/, upperRegex = /[A-Z]/, numberRegex = /[0-9]/, symbolRegex = /[!@#$%^&*]/;

            passwordInput.addEventListener('focus', () => reqsContainer.style.display = 'block');
            passwordInput.addEventListener('input', () => {
                const password = passwordInput.value;
                reqLength.classList.toggle('valid', password.length >= 8);
                reqLower.classList.toggle('valid', lowerRegex.test(password));
                reqUpper.classList.toggle('valid', upperRegex.test(password));
                reqNumber.classList.toggle('valid', numberRegex.test(password));
                reqSymbol.classList.toggle('valid', symbolRegex.test(password));
            });
        }


        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            feedbackMessage.textContent = 'Registrando alumno...';
            feedbackMessage.className = 'feedback-text';

            const formData = new FormData(form);
            const alumnoData = Object.fromEntries(formData.entries());

            if (!alumnoData.matricula || !alumnoData.nombres || !alumnoData.ape_pat || !alumnoData.email || !alumnoData.password || !alumnoData.cve_carrera || !alumnoData.id_dependencia) {
                feedbackMessage.textContent = 'Error: Faltan campos obligatorios.';
                feedbackMessage.className = 'feedback-text error';
                return;
            }
            const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,}$/;
            if (!passwordRegex.test(alumnoData.password)) {
                feedbackMessage.textContent = 'Error: La contraseña no es segura. Debe contener mayúscula, minúscula, número y símbolo (ej. !@#$%).';
                feedbackMessage.className = 'feedback-text error';
                return;
            }

            alumnoData.cve_carrera = parseInt(alumnoData.cve_carrera);
            alumnoData.id_dependencia = parseInt(alumnoData.id_dependencia);

            let response;
            try {
                response = await fetch('http://localhost:3001/api/alumnos', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify(alumnoData)
                });

                if (manejarErrorAutenticacion(response)) return;

                const result = await response.json();

                if (response.ok) {
                    console.log("Respuesta OK");
                    feedbackMessage.textContent = result.mensaje || '¡Alumno registrado con éxito!';
                    feedbackMessage.className = 'feedback-text success';

                    if (result.codigo_verificacion) {
                        showVerificationModal(result.codigo_verificacion);
                    } else {
                        setTimeout(() => {
                            window.location.href = 'admin-ver-alumnos.html';
                        }, 2000);
                    }

                    form.reset();
                    if (reqsContainer) reqsContainer.style.display = 'none';

                    if (matriculaInput) {
                        const prefix = 'A';
                        const randomPart = Math.floor(1000000 + Math.random() * 9000000);
                        matriculaInput.value = prefix + randomPart;
                    }

                } else {
                    console.log("Respuesta NO OK (otro error)");
                    let errorMsg = result.error || 'Error desconocido al registrar.';
                    if (result.errors && Array.isArray(result.errors)) {
                        errorMsg = result.errors.map(e => e.msg).join(' ');
                    }
                    feedbackMessage.textContent = `Error (${response.status}): ${errorMsg}`;
                    feedbackMessage.className = 'feedback-text error';
                }

            } catch (error) {
                console.error(">>> ERROR EN BLOQUE CATCH <<<", error);
            }
        });
    } else {
        console.error("Error: No se encontró el formulario 'registrar-alumno-form'.");
    }

    function showVerificationModal(codigo) {
        const modal = document.createElement('div');
        modal.id = 'verification-modal';
        modal.style.cssText = `
            position: fixed; z-index: 9998; left: 0; top: 0; width: 100%; height: 100%;
            overflow: auto; background-color: rgba(0,0,0,0.6); display: flex;
            align-items: center; justify-content: center;
            font-family: 'Roboto', sans-serif;
        `;

        modal.innerHTML = `
            <div style="background-color: #fff; border-radius: 12px; padding: 25px 30px; width: 400px; max-width: 90%; text-align: center; box-shadow: 0 5px 15px rgba(0,0,0,0.3); animation: popUp 0.3s ease forwards;">
                <span id="close-verification-modal" style="color: #aaa; float: right; font-size: 28px; font-weight: bold; cursor: pointer; line-height: 1; margin-top: -10px;">&times;</span>
                <h2 style="margin-top: 10px; color: #333; font-weight: 700;">¡Alumno Registrado!</h2>
                <p style="font-size: 16px; color: #555; line-height: 1.6;">Entrega el siguiente código de verificación al alumno. Lo necesitará para su primer inicio de sesión.</p>
                
                <div style="background-color: #f4f7f6; border: 2px dashed #0078ff; border-radius: 8px; padding: 15px 20px; margin: 25px 0;">
                    <strong id="verification-code" style="font-size: 2.5em; color: #0078ff; letter-spacing: 3px; font-weight: 700;">${codigo}</strong>
                </div>
                
                <button id="copy-code-btn" style="background-color: #0078ff; color: white; border: none; padding: 12px 20px; border-radius: 5px; cursor: pointer; font-size: 16px; width: 100%; font-weight: bold; transition: background-color 0.2s;">
                    Copiar Código
                </button>
                <p id="copy-feedback" style="font-size: 14px; color: #28a745; height: 15px; margin-top: 10px; margin-bottom: 0;"></p>
            </div>
            
            <style>
                @keyframes popUp { 
                    from { transform: scale(0.8); opacity: 0; } 
                    to { transform: scale(1); opacity: 1; } 
                }
                #copy-code-btn:hover { background-color: #005ad1; }
            </style>
        `;
        document.body.appendChild(modal);

        const closeModal = () => {
            modal.remove();
            window.location.href = 'admin-ver-alumnos.html';
        };

        document.getElementById('close-verification-modal').onclick = closeModal;

        const copyBtn = document.getElementById('copy-code-btn');
        const copyFeedback = document.getElementById('copy-feedback');

        copyBtn.onclick = () => {
            navigator.clipboard.writeText(codigo).then(() => {
                copyFeedback.textContent = '¡Código copiado al portapapeles!';
                copyBtn.style.backgroundColor = '#28a745'; 
                copyBtn.textContent = 'Copiado ✅';
                setTimeout(() => {
                    copyFeedback.textContent = '';
                    copyBtn.style.backgroundColor = '#0078ff';
                    copyBtn.textContent = 'Copiar Código';
                }, 3000);
            }, (err) => {
                copyFeedback.textContent = 'Error al copiar. Por favor, hazlo manualmente.';
            });
        };
    }
   
    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault(); localStorage.removeItem('token'); localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});