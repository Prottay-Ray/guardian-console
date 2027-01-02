# Security

## Reporting a vulnerability

Please report vulnerabilities privately, not in a public issue. Open the **Security** tab of this
repository on GitHub and choose **Report a vulnerability**.

Describe what an attacker can do, the version, and the steps to reproduce it. Leave out real secrets
and personal data.

We aim to answer within 5 working days. When the report is confirmed, we agree with you on a date to
publish the fix and the advisory, and name you in it if you like.

## Supported versions

| Version                                          | Security fixes    |
| ------------------------------------------------ | ----------------- |
| Newest minor version of the newest major version | Yes               |
| Everything older                                 | No, please update |

Guardian has not been released yet. Until 1.0.0, only the newest commit on `main` gets fixes.

## What to know when running the console

The console holds no data of its own. Who may see or change what is decided by `guardian-server`, and
the console only hides what would be refused. [Run the console](https://github.com/Prottay-Ray/guardian/blob/main/docs/operate/containers.md#run-the-console)
says how to run the image without root and with a read-only file system, and what a proxy in front of it has to do.
