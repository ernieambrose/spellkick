import { act, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '../../src/app/AuthProvider';
import { useAuth } from '../../src/app/authContext';
import { stubAuth } from '../helpers/auth';

function Status() {
  return <p>status: {useAuth().status}</p>;
}

function renderWith(client: ReturnType<typeof stubAuth>) {
  return render(
    <AuthProvider client={client}>
      <Status />
    </AuthProvider>,
  );
}

// APP-45: a token cached in this browser outlives an account deleted elsewhere (another device,
// another preview origin). The app has to ask the server, then sign this device out.
describe('AuthProvider: deleted account', () => {
  it('signs out on this device when the server says the account is gone', async () => {
    const client = stubAuth({ signedIn: true, userId: 'owner-1' });
    client.checkUser.mockResolvedValue('gone');
    renderWith(client);
    await waitFor(() => expect(screen.getByText('status: signedOut')).toBeInTheDocument());
    expect(client.signOut).toHaveBeenCalledWith({ local: true });
  });

  it('stays signed in when the check is ok or unknown (offline)', async () => {
    for (const answer of ['ok', 'unknown'] as const) {
      const client = stubAuth({ signedIn: true, userId: 'owner-1' });
      client.checkUser.mockResolvedValue(answer);
      const { unmount } = renderWith(client);
      await waitFor(() => expect(client.checkUser).toHaveBeenCalled());
      expect(screen.getByText('status: signedIn')).toBeInTheDocument();
      expect(client.signOut).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("doesn't check when nobody is signed in", async () => {
    const client = stubAuth({ signedIn: false });
    renderWith(client);
    await waitFor(() => expect(screen.getByText('status: signedOut')).toBeInTheDocument());
    expect(client.checkUser).not.toHaveBeenCalled();
  });

  it('checks again when an open tab comes back into view', async () => {
    const client = stubAuth({ signedIn: true, userId: 'owner-1' });
    renderWith(client);
    await waitFor(() => expect(client.checkUser).toHaveBeenCalledTimes(1));

    client.checkUser.mockResolvedValue('gone');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(screen.getByText('status: signedOut')).toBeInTheDocument());
  });
});
