document.addEventListener("DOMContentLoaded", () => {

  
    function manejarErrorAutenticacion(response) {
        if (response.status === 401 || response.status === 403) {
            console.error("Sesión expirada o inválida. Redirigiendo al login.");
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
            return true;
        }

        if (response.status === 412) {
            console.error("Cambio de contraseña forzado. Redirigiendo a pantalla de cambio.");
            window.location.href = 'cambiar-contrasena-forzado.html'; // PENDIENTE DE CREAR
            return true;
        }

        return false;
    }
   
    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ADMIN') {
        window.location.href = 'login.html';
        return;
    }
    const usuario = JSON.parse(usuarioString);

    const tableBody = document.getElementById("logs-table-body");
    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    if (nombreUsuarioSpan) {
        nombreUsuarioSpan.textContent = usuario.username;
    }
    if (!tableBody) {
        console.error("Error crítico: El elemento tbody con id 'logs-table-body' no se encontró en el HTML.");
        return;
    }

    cargarLogs();

    async function cargarLogs() {
        tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center;">Cargando registros de auditoría...</td></tr>`;

        try {
            const response = await fetch(`http://localhost:3001/api/auditoria`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;

            if (!response.ok) {
                let errorMsg = `Error en la API: ${response.statusText}`;
                try {
                    const errorData = await response.json();
                    errorMsg = errorData.error || errorMsg;
                } catch (e) {  }
                throw new Error(errorMsg);
            }

            const logs = await response.json();
            mostrarLogs(logs);

        } catch (error) {
            console.error("Error al cargar logs:", error);
            if (!error.message.includes('401') && !error.message.includes('403') && !error.message.includes('412')) {
                tableBody.innerHTML = `<tr><td colspan="5" style="color: red; text-align: center;">Error al conectar o procesar los logs. ${error.message}</td></tr>`;
            }
        }
    }

    function mostrarLogs(logs) {
        tableBody.innerHTML = "";
        if (!Array.isArray(logs)) {
            console.error("Error: La respuesta de la API no es un array:", logs);
            tableBody.innerHTML = `<tr><td colspan="5" style="color: red; text-align: center;">Error: Formato de datos inesperado recibido del servidor.</td></tr>`;
            return;
        }
        if (logs.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #555;">No hay registros de auditoría recientes.</td></tr>`;
            return;
        }
        logs.forEach(log => {
            const tr = document.createElement("tr");
            let rowClass = '';
            if (log.tipo_operacion === 'DELETE' || (log.tipo_registro && log.tipo_registro.includes('Crítico: SÍ'))) {
                rowClass = 'table-critical';
            } else if (log.tipo_operacion === 'HISTORIAL' || log.tipo_operacion === 'UPDATE') {
                rowClass = 'table-update';
            }
            tr.className = rowClass;
            const fechaFormateada = log.fecha ? new Date(log.fecha).toLocaleString('es-ES') : 'Fecha inválida';
            const usuarioSimple = log.usuario ? log.usuario.split('@')[0] : 'N/A';
            tr.innerHTML = `
                <td>${fechaFormateada}</td>
                <td>${log.tipo_operacion || 'N/A'}</td>
                <td>${log.tabla_afectada || 'N/A'}</td>
                <td>${usuarioSimple}</td>
                <td><pre>${log.mensaje}</pre></td>
            `;
            tableBody.appendChild(tr);
        });
    }

    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});