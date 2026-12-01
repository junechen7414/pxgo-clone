import com.sun.tools.attach.VirtualMachine;
import javax.management.ObjectName;
import javax.management.remote.JMXConnectorFactory;
import javax.management.remote.JMXServiceURL;

/**
 * Integration-runner helper only: close the JVM owned by the runner after checking its database.
 * The runner opts that process into Spring's local admin MBean; no production endpoint is added.
 */
class StopBackend {
    public static void main(String[] args) throws Exception {
        var vm = VirtualMachine.attach(args[0]);
        String address;
        try {
            address = vm.startLocalManagementAgent();
        } finally {
            vm.detach();
        }
        boolean requested = false;
        try (var connector = JMXConnectorFactory.connect(new JMXServiceURL(address))) {
            var server = connector.getMBeanServerConnection();
            var bean = new ObjectName("org.springframework.boot:type=Admin,name=SpringApplication");
            Object actualUrl = server.invoke(bean, "getProperty", new Object[]{"spring.datasource.url"},
                    new String[]{"java.lang.String"});
            if (!args[1].equals(actualUrl)) {
                throw new IllegalStateException("Refusing to stop a different database/application");
            }
            requested = true;
            server.invoke(bean, "shutdown", new Object[0], new String[0]);
        } catch (java.io.IOException failure) {
            if (!requested) throw failure;
            // JVM shutdown may close JMX before the reply; the runner still checks exit 0 and close logs.
        }
    }
}
